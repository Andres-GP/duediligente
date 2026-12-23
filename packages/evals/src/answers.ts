import {
  judge,
  parseNumber,
  runAgent,
  Tracer,
  type DataSource,
  type Llm,
  type Verdict,
} from "@duediligente/ai";
import { ratios, type Filing, type RatioName } from "@duediligente/core";

/**
 * End-to-end answer evaluation on live data. For each company the expected
 * value is computed deterministically from its latest filing, then the agent
 * is asked in plain Spanish. Scored in code: right number, right citation,
 * guardrail passed. Scored by an LLM judge: faithful to the evidence, answers
 * the question, clarity.
 */

export interface AnswerCase {
  readonly nit: string;
  readonly name: string;
  readonly ratio: RatioName;
  readonly question: string;
  readonly expected: number;
  readonly filing: string;
}

const QUESTIONS: Partial<Record<RatioName, (name: string, year: string) => string>> = {
  currentRatio: (n, y) => `¿Cuál fue la liquidez corriente de ${n} en ${y}?`,
  debtRatio: (n, y) => `¿Qué tan endeudada estaba ${n} al cierre de ${y}?`,
  netMargin: (n, y) => `¿Qué margen neto tuvo ${n} en ${y}?`,
};

/** Build cases from each company's latest filing; the ratio rotates so all three are covered. */
export function buildCases(
  companies: readonly { nit: string; name: string; filings: readonly Filing[] }[],
): AnswerCase[] {
  const names = Object.keys(QUESTIONS) as RatioName[];
  return companies.flatMap((c, i) => {
    const last = c.filings[0];
    if (!last) return [];
    const want = names[i % names.length] as RatioName;
    const r = ratios(last).find((x) => x.name === want);
    const q = QUESTIONS[want];
    if (!r || !q) return [];
    return [
      {
        nit: c.nit,
        name: c.name,
        ratio: want,
        question: q(c.name, last.cutoff.slice(0, 4)),
        expected: r.value,
        filing: last.filing,
      },
    ];
  });
}

export interface CaseResult {
  readonly case: AnswerCase;
  readonly correctNumber: boolean;
  readonly correctCitation: boolean;
  readonly grounded: boolean;
  readonly verdict: Verdict | null;
  readonly error?: string;
}

/** True if the answer states the expected value at the precision it was rounded to. */
export function mentions(answer: string, expected: number): boolean {
  return [...answer.matchAll(/\d+(?:[.,]\d+)*/g)].some(
    (m) => Math.abs(parseNumber(m[0]) - expected) < 0.051,
  );
}

export async function evaluateAnswers(
  llm: Llm,
  judgeLlm: Llm,
  data: DataSource,
  cases: readonly AnswerCase[],
): Promise<{ results: CaseResult[]; tracer: Tracer }> {
  const tracer = new Tracer();
  const agent = tracer.wrap(llm, "agent");
  const grader = tracer.wrap(judgeLlm, "judge");
  const results: CaseResult[] = [];
  for (const c of cases) {
    try {
      const r = await runAgent(agent, data, c.question);
      const verdict = await judge(grader, {
        question: c.question,
        evidence: r.steps.map((s) => s.output),
        answer: r.answer,
      });
      results.push({
        case: c,
        correctNumber: mentions(r.answer, c.expected),
        correctCitation: r.citations.includes(c.filing),
        grounded: r.grounded,
        verdict,
      });
    } catch (error) {
      results.push({
        case: c,
        correctNumber: false,
        correctCitation: false,
        grounded: false,
        verdict: null,
        error: error instanceof Error ? error.message.slice(0, 200) : String(error),
      });
    }
  }
  return { results, tracer };
}
