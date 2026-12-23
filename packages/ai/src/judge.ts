import { z } from "zod";
import type { Llm } from "./llm.js";

/**
 * LLM-as-judge for answer quality, used by the evaluation suite only.
 *
 * The judge sees the question, the tool outputs the agent saw, and the answer.
 * It grades against that evidence, never against its own knowledge, and must
 * return a structured verdict. Deterministic checks (numbers, citations) stay
 * in code; the judge covers what code can't: faithfulness of the reasoning,
 * whether the question was actually answered, and clarity.
 */

const Verdict = z.object({
  faithful: z.boolean().describe("Every claim is supported by the evidence"),
  answers_question: z
    .boolean()
    .describe("It answers what was asked, or asks a needed clarification"),
  clarity: z.number().int().min(1).max(5).describe("1 confusing, 5 clear to a non-expert"),
  issues: z.array(z.string()).describe("Unsupported claims or problems, empty if none"),
});
export type Verdict = z.infer<typeof Verdict>;

export const VERDICT_SCHEMA = z.toJSONSchema(Verdict) as Record<string, unknown>;

const SYSTEM = `You grade answers from a financial analysis assistant.
Judge ONLY against the EVIDENCE block. Do not use outside knowledge.
A claim is unsupported if the evidence does not state it or directly imply it.
Interpreting a ratio (e.g. "a current ratio below 1 means short-term debts exceed short-term assets") counts as supported.
Be strict about invented figures, wrong years and wrong companies.`;

export async function judge(
  llm: Llm,
  input: { question: string; evidence: unknown; answer: string },
): Promise<Verdict> {
  const text = [
    `QUESTION:\n${input.question}`,
    `EVIDENCE (tool outputs, JSON):\n${JSON.stringify(input.evidence).slice(0, 60_000)}`,
    `ANSWER:\n${input.answer}`,
  ].join("\n\n");
  const result = await llm.generate({
    system: SYSTEM,
    messages: [{ role: "user", text }],
    jsonSchema: VERDICT_SCHEMA,
    temperature: 0,
  });
  return Verdict.parse(JSON.parse(result.text));
}
