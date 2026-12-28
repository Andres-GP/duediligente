import {
  CompanyIndex,
  InsolvencyIndex,
  Socrata,
  Supersociedades,
  type Filing,
  type InsolvencyFile,
  type Profile,
  type RiskModel,
} from "@duediligente/core";
import { describe, expect, it } from "vitest";
import {
  LiveData,
  filingsIn,
  judge,
  numbersIn,
  parseNumber,
  runAgent,
  ungroundedNumbers,
  unknownCitations,
  type DataSource,
} from "../src/index.js";
import { ScriptedLlm } from "./fake.js";

function filing(y: number, lines: Record<string, number>): Filing {
  const id = `${String(y + 1)}-01-00000${String(y % 10)}`;
  const out: Record<string, { value: number; concept: string; filing: string }> = {};
  for (const [k, v] of Object.entries(lines)) out[k] = { value: v, concept: k, filing: id };
  return {
    cutoff: `${String(y)}-12-31`,
    filing: id,
    entryPoint: "NIIF Plenas - Individual",
    lines: out,
  };
}

const ACME: Filing[] = [
  filing(2024, {
    currentAssets: 600,
    currentLiabilities: 300,
    totalAssets: 1000,
    totalLiabilities: 400,
    equity: 600,
    revenue: 2_000_000,
    netIncome: 180_000,
  }),
  filing(2023, {
    currentAssets: 500,
    currentLiabilities: 300,
    revenue: 1_600_000,
    netIncome: 100_000,
  }),
];
const PROFILE: Profile = {
  nit: "900111111",
  name: "ACME SAS",
  status: "ACTIVA",
  ciiu: "H4923 - Transporte",
  department: "ANTIOQUIA",
  city: "MEDELLIN",
  legalForm: null,
  activity: null,
  auditorOpinion: "Limpia",
  lastCutoff: "2024-12-31",
};
const index = new CompanyIndex({
  built: "x",
  columns: [
    "nit",
    "name",
    "department",
    "city",
    "ciiu",
    "sector",
    "status",
    "lastYear",
    "activity",
  ],
  rows: [
    [
      "900111111",
      "ACME SAS",
      "ANTIOQUIA",
      "MEDELLIN-ANTIOQUIA",
      "H4923",
      "Transporte",
      "ACTIVA",
      2025,
      "",
    ],
    ["900222222", "BETA SAS", "VALLE", "CALI-VALLE", "H4923", "Transporte", "ACTIVA", 2025, ""],
  ],
});

const data: DataSource = {
  search: (q, o) => Promise.resolve(index.search(q, o)),
  filings: (nit) =>
    Promise.resolve(nit === "900111111" ? ACME : nit === "900222222" ? [ACME[1] as Filing] : []),
  profile: (nit) => Promise.resolve(nit === "900111111" ? PROFILE : null),
};

class Offline extends Supersociedades {
  override filings(nit: string) {
    return data.filings(nit);
  }
  override profile(nit: string) {
    return data.profile(nit);
  }
}

describe("runAgent", () => {
  it("tells the model about insolvency, and about risk only when there is no proceeding", async () => {
    const model: RiskModel = {
      version: "test",
      horizonMonths: 24,
      intercept: 0,
      features: { debtRatio: { edges: [0.3], points: [0, 1], missing: 0, average: 0 } },
      cuts: [0.5],
      groups: [
        { share: 0.9, companies: 900, cases: 5, rate: 0.0056 },
        { share: 0.1, companies: 100, cases: 15, rate: 0.15 },
      ],
    };
    const report = async (rows: InsolvencyFile["rows"], answer: string) => {
      const live = new LiveData(index, new Offline(new Socrata()), null, {
        riskModel: model,
        insolvencies: new InsolvencyIndex({ source: "", asOf: "2026-12", rows }),
      });
      const llm = new ScriptedLlm([
        { calls: [{ name: "company_report", args: { nit: "900111111" } }] },
        answer,
      ]);
      const r = await runAgent(llm, live, "¿Riesgo de ACME?");
      return { grounded: r.grounded, text: JSON.stringify(r.steps[0]?.output) };
    };
    const healthy = await report(
      [],
      "De cada 100 empresas con cifras parecidas, 15 entraron en insolvencia.",
    );
    expect(healthy.grounded).toBe(true);
    expect(healthy.text).toContain("De cada 100 empresas con cifras parecidas, 15 entraron");
    expect(healthy.text).toContain("none on record");
    const open = await report([["900111111", "L", "2025-03", "2026-12"]], "Está en liquidación.");
    expect(open.text).toContain('"kind":"liquidation"');
    expect(open.text).not.toContain("insolvency_risk");
    // Without a model there is no score, and nothing breaks.
    expect(new LiveData(index, new Offline(new Socrata())).risk(ACME)).toBeNull();
  });

  it("searches, reads the report and answers with verified citations", async () => {
    const llm = new ScriptedLlm([
      { calls: [{ name: "search_companies", args: { query: "acme" } }] },
      { calls: [{ name: "company_report", args: { nit: "900111111" } }] },
      "ACME SAS tuvo liquidez corriente de 2 en 2024 (radicado 2025-01-000004), con ingresos de $2 mil millones. No es asesoría financiera.",
    ]);
    const r = await runAgent(llm, data, "¿Está sana ACME?");
    expect(r.grounded).toBe(true);
    expect(r.citations).toEqual(["2025-01-000004"]);
    expect(r.steps.map((s) => s.tool)).toEqual(["search_companies", "company_report"]);
    const report = r.steps[1]?.output as {
      years: { figures: Record<string, string>; revenue_growth_pct: number }[];
    };
    expect(report.years[0]?.figures.ingresos).toBe("$2 mil millones");
    expect(report.years[0]?.revenue_growth_pct).toBe(25);
    expect(llm.requests[0]?.tools?.map((t) => t.name)).toEqual([
      "search_companies",
      "company_report",
      "compare_companies",
    ]);
  });

  it("sends invented numbers and citations back once, then flags them", async () => {
    const llm = new ScriptedLlm([
      { calls: [{ name: "company_report", args: { nit: "900111111" } }] },
      "Liquidez de 2,47 (radicado 2025-01-999999).",
      "Liquidez de 2,47 (radicado 2025-01-999999).",
    ]);
    const r = await runAgent(llm, data, "liquidez de ACME");
    expect(r.grounded).toBe(false);
    expect(r.ungrounded).toEqual(["2,47"]);
    expect(r.badCitations).toEqual(["2025-01-999999"]);
    const nudge = llm.requests[2]?.messages.at(-1);
    expect(nudge && "text" in nudge ? nudge.text : "").toContain("filing ids not returned");
  });

  it("compares companies and reports missing data, unknown tools and bad args", async () => {
    const llm = new ScriptedLlm([
      {
        calls: [
          { name: "compare_companies", args: { nits: ["900111111", "900222222", "900333333"] } },
          { name: "company_report", args: { nit: "900333333" } },
          { name: "company_report", args: { nit: "abc" } },
          { name: "nope", args: {} },
        ],
      },
      "Listo.",
    ]);
    const r = await runAgent(llm, data, "compara", {
      history: [
        { role: "user", text: "hola" },
        { role: "model", text: "¿Qué empresa?" },
      ],
    });
    const [compare, missing, bad, unknown] = r.steps.map((s) => s.output) as Record<
      string,
      unknown
    >[];
    const rows = (compare as { companies: Record<string, unknown>[] }).companies;
    expect(rows[0]).toMatchObject({
      name: "ACME SAS",
      year: 2024,
      overall: "good",
      revenue: "$2 mil millones",
    });
    expect(rows[0]?.ratios).toMatchObject({ "Liquidez corriente": "2x", Endeudamiento: "40 %" });
    expect(rows[1]).toMatchObject({ nit: "900222222", year: 2023, revenue: "$1,6 mil millones" });
    expect(rows[2]).toMatchObject({ error: "no recent filings" });
    expect(missing).toMatchObject({ error: expect.stringContaining("No year-end") as unknown });
    expect(bad).toHaveProperty("error");
    expect(unknown).toEqual({ error: "Unknown tool nope" });
    expect(llm.requests[0]?.messages).toHaveLength(3);
  });

  it("stops after max steps", async () => {
    const loop = Array.from({ length: 3 }, () => ({
      calls: [{ name: "search_companies", args: { query: "x" } }],
    }));
    await expect(runAgent(new ScriptedLlm(loop), data, "x", { maxSteps: 2 })).rejects.toThrow(
      "2 steps",
    );
  });
});

describe("grounding", () => {
  it("parses Colombian and English number formats", () => {
    expect(parseNumber("13.553.691.762")).toBe(13553691762);
    expect(parseNumber("1.234,5")).toBe(1234.5);
    expect(parseNumber("1,234.5")).toBe(1234.5);
    expect(parseNumber("13,55")).toBe(13.55);
    expect(parseNumber("2.5")).toBe(2.5);
  });

  it("collects numbers and filing ids from tool output", () => {
    const out = { a: [1, "liquidez 2,5 en radicado 2025-01-000123"], b: { c: "$13,55 billones" } };
    expect([...numbersIn(out)]).toEqual(expect.arrayContaining([1, 2.5, 13.55]));
    expect([...filingsIn(out)]).toEqual(["2025-01-000123"]);
  });

  it("lets years, small counts and matching precision through", () => {
    const g = new Set([2.4567, 40]);
    expect(ungroundedNumbers("En 2024, 3 señales; liquidez 2,46 y 40 %", g)).toEqual([]);
    expect(ungroundedNumbers("liquidez 2,7 y 41 %", g)).toEqual(["2,7", "41"]);
    expect(
      unknownCitations("(radicado 2025-01-000123) y 2024-01-000001", new Set(["2025-01-000123"])),
    ).toEqual(["2024-01-000001"]);
  });
});

describe("judge", () => {
  it("returns a validated verdict from structured output", async () => {
    const llm = new ScriptedLlm([
      JSON.stringify({ faithful: true, answers_question: true, clarity: 4, issues: [] }),
    ]);
    const v = await judge(llm, { question: "q", evidence: { a: 1 }, answer: "a" });
    expect(v.clarity).toBe(4);
    expect(llm.requests[0]?.jsonSchema).toBeDefined();
    await expect(
      judge(new ScriptedLlm(['{"faithful":"yes"}']), { question: "q", evidence: {}, answer: "a" }),
    ).rejects.toThrow();
  });
});
