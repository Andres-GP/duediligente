import { writeFileSync } from "node:fs";
import {
  GeminiEmbedder,
  GeminiLlm,
  LiveData,
  OpenAICompatibleLlm,
  withRetry,
  type Llm,
} from "@duediligente/ai";
import { Socrata, Supersociedades } from "@duediligente/core";
import { buildCases, evaluateAnswers } from "../answers.js";
import { loadIndex } from "../data.js";
import { mulberry32 } from "../retrieval.js";

/*
 * Usage:
 *   GEMINI_API_KEY=... pnpm eval:answers            # CASES defaults to 9
 *   LOCAL_BASE_URL=http://localhost:11434/v1 LOCAL_MODEL=qwen3 GEMINI_API_KEY=... pnpm eval:answers
 * The judge always runs on Gemini; the agent can run on a local model to compare.
 */
const key = process.env.GEMINI_API_KEY;
if (!key) throw new Error("Set GEMINI_API_KEY (the judge needs it).");
const gemini = withRetry(
  new GeminiLlm({
    apiKey: key,
    ...(process.env.GEMINI_MODEL ? { model: process.env.GEMINI_MODEL } : {}),
  }),
);
const local = process.env.LOCAL_BASE_URL;
const agentLlm: Llm = local
  ? new OpenAICompatibleLlm({ baseUrl: local, model: process.env.LOCAL_MODEL ?? "qwen3" })
  : gemini;

const index = loadIndex();
const data = new LiveData(
  index,
  new Supersociedades(
    new Socrata({
      ...(process.env.SOCRATA_APP_TOKEN ? { appToken: process.env.SOCRATA_APP_TOKEN } : {}),
    }),
  ),
  new GeminiEmbedder({ apiKey: key }),
);

// Seeded sample of active companies with a recent filing: same companies every run.
const n = Number(process.env.CASES ?? 9);
const rand = mulberry32(42);
const pool = index.companies.filter((c) => c.status === "ACTIVA" && c.lastYear >= 2024);
const picked: { nit: string; name: string; filings: Awaited<ReturnType<typeof data.filings>> }[] =
  [];
const tried = new Set<string>();
while (picked.length < n && tried.size < 60) {
  const c = pool[Math.floor(rand() * pool.length)];
  if (!c || tried.has(c.nit)) continue;
  tried.add(c.nit);
  const filings = await data.filings(c.nit);
  if (filings[0]?.lines.currentAssets && filings[0].lines.revenue)
    picked.push({ nit: c.nit, name: c.name, filings });
}

const cases = buildCases(picked);
const { results, tracer } = await evaluateAnswers(agentLlm, gemini, data, cases);
const s = tracer.summary();
const rate = (f: (r: (typeof results)[number]) => boolean) =>
  `${((results.filter(f).length / Math.max(1, results.length)) * 100).toFixed(0)}%`;
const judged = results.filter((r) => r.verdict);
const clarity =
  judged.reduce((a, r) => a + (r.verdict?.clarity ?? 0), 0) / Math.max(1, judged.length);

const lines = [
  `# Answer evaluation, ${new Date().toISOString().slice(0, 10)}`,
  "",
  `Agent: \`${agentLlm.provider}/${agentLlm.model}\`. Judge: \`${gemini.provider}/${gemini.model}\`. ${String(results.length)} questions on live filings.`,
  "",
  "| Metric | Value |",
  "|---|---|",
  `| Correct figure | ${rate((r) => r.correctNumber)} |`,
  `| Cites the right filing | ${rate((r) => r.correctCitation)} |`,
  `| Passed the number and citation guardrail | ${rate((r) => r.grounded)} |`,
  `| Judge: faithful to the evidence | ${rate((r) => r.verdict?.faithful === true)} |`,
  `| Judge: answers the question | ${rate((r) => r.verdict?.answers_question === true)} |`,
  `| Judge: clarity (1-5) | ${clarity.toFixed(1)} |`,
  `| Errors | ${String(results.filter((r) => r.error).length)} |`,
  `| Model calls | ${String(s.calls)} |`,
  `| Tokens in / out | ${String(s.inputTokens)} / ${String(s.outputTokens)} |`,
  `| Mean latency per call | ${(s.latencyMs / Math.max(1, s.calls) / 1000).toFixed(2)} s |`,
  `| Cost | ${s.costUsd.toFixed(4)} USD (free tier) |`,
  "",
  "| Question | Expected | Figure | Citation | Judge issues |",
  "|---|---|---|---|---|",
  ...results.map(
    (r) =>
      `| ${r.case.question} | ${String(r.case.expected)} | ${r.correctNumber ? "✓" : "✗"} | ${r.correctCitation ? "✓" : "✗"} | ${r.error ?? r.verdict?.issues.join("; ") ?? ""} |`,
  ),
];
writeFileSync(
  new URL(`../../reports/answers-${agentLlm.model}.md`, import.meta.url),
  lines.join("\n") + "\n",
);
console.log(lines.join("\n"));
