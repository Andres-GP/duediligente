import {
  assess,
  formatCop,
  growth,
  ratios,
  type Filing,
  type InsolvencyCase,
  type Profile,
  type Risk,
  type SearchOptions,
  type SearchResult,
} from "@duediligente/core";
import { z } from "zod";
import { filingsIn, numbersIn, ungroundedNumbers, unknownCitations } from "./grounding.js";
import type { Llm, Message, ToolCall, ToolResult, ToolSpec } from "./llm.js";

/**
 * A tool-using analyst. It finds companies with hybrid search, reads their
 * filings through deterministic tools, and answers with every figure cited
 * to a filing. Two guardrails run on the answer: numbers must come from a
 * tool, and cited filing ids must exist in what the tools returned.
 */

export interface DataSource {
  search(query: string, options?: SearchOptions): Promise<SearchResult>;
  filings(nit: string): Promise<Filing[]>;
  profile(nit: string): Promise<Profile | null>;
  /** Insolvency risk of companies with similar figures. Optional: needs a model. */
  risk?(filings: readonly Filing[]): Risk | null;
  /** Insolvency proceedings before Supersociedades. */
  insolvency?(nit: string): InsolvencyCase | null;
}

/** Both facts in words the model can repeat as they are. */
function outlook(data: DataSource, nit: string, all: readonly Filing[]) {
  const insolvency = data.insolvency?.(nit) ?? null;
  // In a proceeding already, a forecast adds nothing.
  const risk = insolvency?.current ? null : (data.risk?.(all) ?? null);
  return {
    insolvency,
    risk,
    facts: {
      insolvency_proceeding: insolvency
        ? { ...insolvency, source: "Supersociedades, lista mensual de insolvencia" }
        : "none on record",
      ...(risk
        ? {
            insolvency_risk: {
              meaning: `De cada 100 empresas con cifras parecidas, ${risk.per100.toLocaleString("es-CO")} entraron en insolvencia en los ${String(risk.horizonMonths)} meses siguientes. El promedio es ${risk.average100.toLocaleString("es-CO")}.`,
              raises_risk: risk.raises.map((d) => d.label),
              lowers_risk: risk.lowers.map((d) => d.label),
              filing: risk.filing,
            },
          }
        : {}),
    },
  };
}

const Nit = z.string().regex(/^\d{6,12}$/, "NIT: digits only, without check digit");
const SearchArgs = z.object({
  query: z.string().min(1).describe("Company name, NIT, sector or place, in the user's words"),
  limit: z.number().int().min(1).max(10).optional(),
});
const ReportArgs = z.object({ nit: Nit });
const CompareArgs = z.object({ nits: z.array(Nit).min(2).max(8) });

export const TOOLS: readonly ToolSpec[] = [
  {
    name: "search_companies",
    description:
      "Find Colombian companies that file with Supersociedades, by name, NIT, sector or place. Returns NITs to use with the other tools.",
    parameters: z.toJSONSchema(SearchArgs),
  },
  {
    name: "company_report",
    description:
      "Financial health of one company: key figures, ratios with formulas, growth and risk signals for its last three year-end filings, each with its filing id.",
    parameters: z.toJSONSchema(ReportArgs),
  },
  {
    name: "compare_companies",
    description:
      "Side-by-side key ratios of 2 to 8 companies from their latest filing. Use it to rank or compare.",
    parameters: z.toJSONSchema(CompareArgs),
  },
];

const SYSTEM = `You are DueDiligente, an analyst of Colombian companies' public financial statements (Supersociedades).
Answer in the user's language, in short paragraphs or a short list. No jargon without a one-line explanation.
- Use tools for every fact. Never compute, convert or estimate numbers yourself: copy figures exactly as the tools return them, including the display strings for amounts.
- After each figure, cite its filing like this: (radicado 2024-01-123456).
- If several companies match a name, say so and ask which one, listing NIT and city.
- Explain what the ratios mean for someone deciding whether to give credit or sign with the company.
- If insolvency_proceeding is current, say it first: it matters more than any ratio.
- insolvency_risk is about companies with similar figures, not a forecast for this one. Repeat its meaning, never "it will go bankrupt".
- "Cuentas por pagar, en días de costo" includes debts to partners and related companies: never say it is how long the company takes to pay.
- Say which year the data is from. If data is missing or old, say it.
- This is information from public filings, not a credit rating or financial advice. Say so briefly at the end.`;

const UNIT = { "%": " %", x: "x", d: " días" } as const;
const KEY_RATIOS = [
  "currentRatio",
  "debtRatio",
  "netMargin",
  "roe",
  "interestCoverage",
  "payableDays",
] as const;

function year(f: Filing): number {
  return Number(f.cutoff.slice(0, 4));
}

function figures(f: Filing): Record<string, string> {
  const out: Record<string, string> = {};
  const pick = {
    revenue: "ingresos",
    netIncome: "ganancia_neta",
    totalAssets: "activos",
    equity: "patrimonio",
    totalLiabilities: "pasivos",
  } as const;
  for (const [line, label] of Object.entries(pick) as [keyof typeof pick, string][]) {
    const v = f.lines[line];
    if (v) out[label] = formatCop(v.value);
  }
  return out;
}

export interface AgentStep {
  readonly tool: string;
  readonly args: Record<string, unknown>;
  readonly output: unknown;
}

export interface AgentResult {
  readonly answer: string;
  readonly steps: readonly AgentStep[];
  /** False when the answer kept numbers or citations no tool produced. The UI must flag it. */
  readonly grounded: boolean;
  readonly ungrounded: readonly string[];
  readonly badCitations: readonly string[];
  /** Filing ids the answer cites, all verified against tool output. */
  readonly citations: readonly string[];
}

export interface AgentOptions {
  readonly maxSteps?: number;
  /** Earlier turns, so follow-up questions work. Model turns are text only. */
  readonly history?: readonly { readonly role: "user" | "model"; readonly text: string }[];
}

export async function runAgent(
  llm: Llm,
  data: DataSource,
  question: string,
  options: AgentOptions = {},
): Promise<AgentResult> {
  const maxSteps = options.maxSteps ?? 8;
  const messages: Message[] = [
    ...(options.history ?? []).map((h): Message =>
      h.role === "user"
        ? { role: "user", text: h.text }
        : { role: "model", text: h.text, toolCalls: [] },
    ),
    { role: "user", text: question },
  ];
  const steps: AgentStep[] = [];
  // Numbers the person wrote ("90 días") may be repeated back to them.
  const numbers = numbersIn([
    question,
    ...(options.history ?? []).flatMap((h) => (h.role === "user" ? [h.text] : [])),
  ]);
  const filings = new Set<string>();
  let retried = false;

  const execute = async (call: ToolCall): Promise<unknown> => {
    switch (call.name) {
      case "search_companies": {
        const args = SearchArgs.parse(call.args);
        const r = await data.search(args.query, { limit: args.limit ?? 6 });
        return {
          mode: r.mode,
          filters: r.filters,
          results: r.hits.map((h) => ({
            nit: h.company.nit,
            name: h.company.name,
            city: h.company.city.split("-")[0],
            sector: h.company.sector,
            status: h.company.status,
            last_filing_year: h.company.lastYear,
          })),
        };
      }
      case "company_report": {
        const { nit } = ReportArgs.parse(call.args);
        const [profile, all] = await Promise.all([data.profile(nit), data.filings(nit)]);
        if (all.length === 0)
          return {
            nit,
            ...outlook(data, nit, all).facts,
            error: "No year-end filings in the last six years.",
          };
        const recent = all.slice(0, 3);
        const look = outlook(data, nit, all);
        const health = assess(all, profile, look);
        return {
          nit,
          name: profile?.name,
          status: profile?.status,
          sector: profile?.ciiu,
          city: profile?.city,
          auditor_opinion: profile?.auditorOpinion,
          units: "Amounts in Colombian pesos, as filed.",
          overall: health.level,
          ...look.facts,
          signals: health.signals.map((s) => ({
            level: s.level,
            title: s.title,
            detail: s.detail,
            filing: s.filing,
          })),
          years: recent.map((f, i) => ({
            year: year(f),
            filing: f.filing,
            statements: f.entryPoint,
            figures: figures(f),
            revenue_growth_pct: growth(f, recent[i + 1] ?? all[i + 1], "revenue"),
            ratios: ratios(f).map((r) => ({
              name: r.label,
              value: r.value,
              unit: r.unit,
              formula: r.formula,
            })),
          })),
        };
      }
      case "compare_companies": {
        const { nits } = CompareArgs.parse(call.args);
        const rows = await Promise.all(
          nits.map(async (nit) => {
            const [profile, all] = await Promise.all([data.profile(nit), data.filings(nit)]);
            const last = all[0];
            if (!last) return { nit, name: profile?.name, error: "no recent filings" };
            const r = new Map(ratios(last).map((x) => [x.name, x]));
            const look = outlook(data, nit, all);
            return {
              nit,
              name: profile?.name,
              year: year(last),
              filing: last.filing,
              overall: assess(all, profile, look).level,
              ...look.facts,
              revenue: last.lines.revenue ? formatCop(last.lines.revenue.value) : null,
              ratios: Object.fromEntries(
                KEY_RATIOS.flatMap((k) => {
                  const x = r.get(k);
                  return x ? [[x.label, `${String(x.value)}${UNIT[x.unit]}`]] : [];
                }),
              ),
            };
          }),
        );
        return { companies: rows };
      }
      default:
        return { error: `Unknown tool ${call.name}` };
    }
  };

  for (let step = 0; step < maxSteps; step++) {
    const result = await llm.generate({ system: SYSTEM, messages, tools: TOOLS, temperature: 0.2 });
    messages.push({
      role: "model",
      text: result.text,
      toolCalls: result.toolCalls,
      raw: result.raw,
    });

    if (result.toolCalls.length > 0) {
      // Tools run in parallel; steps are recorded in call order.
      const results: ToolResult[] = await Promise.all(
        result.toolCalls.map(async (call) => {
          try {
            return { call, output: await execute(call) };
          } catch (error) {
            return {
              call,
              output: { error: error instanceof Error ? error.message : String(error) },
            };
          }
        }),
      );
      for (const { call, output } of results) {
        numbersIn(output, numbers);
        filingsIn(output, filings);
        steps.push({ tool: call.name, args: call.args, output });
      }
      messages.push({ role: "tool", results });
      continue;
    }

    const ungrounded = ungroundedNumbers(result.text, numbers);
    const badCitations = unknownCitations(result.text, filings);
    if ((ungrounded.length > 0 || badCitations.length > 0) && !retried) {
      retried = true;
      const problems = [
        ungrounded.length ? `numbers not returned by any tool: ${ungrounded.join(", ")}` : "",
        badCitations.length
          ? `filing ids not returned by any tool: ${badCitations.join(", ")}`
          : "",
      ].filter(Boolean);
      messages.push({
        role: "user",
        text: `Your answer has ${problems.join("; ")}. Rewrite it using only figures and filing ids exactly as the tools returned them.`,
      });
      continue;
    }
    const cited = [...new Set([...filingsIn(result.text)])].filter((id) => filings.has(id));
    return {
      answer: result.text,
      steps,
      grounded: ungrounded.length === 0 && badCitations.length === 0,
      ungrounded,
      badCitations,
      citations: cited,
    };
  }
  throw new Error(`agent did not finish in ${String(maxSteps)} steps`);
}
