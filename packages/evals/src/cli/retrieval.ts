import { writeFileSync } from "node:fs";
import { GeminiEmbedder } from "@duediligente/ai";
import { loadIndex } from "../data.js";
import { SECTOR_QUERIES, evaluateNames, evaluateSectors, nameQueries } from "../retrieval.js";

/*
 * Usage:
 *   pnpm eval:retrieval                    # names + lexical sector search, no key needed
 *   GEMINI_API_KEY=... pnpm eval:retrieval # adds hybrid sector search (one embedding call)
 */
const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
const index = loadIndex();
const names = evaluateNames(index, nameQueries(index, 7, 200));
const lexical = evaluateSectors(index, null);

let hybrid: ReturnType<typeof evaluateSectors> | null = null;
const key = process.env.GEMINI_API_KEY;
if (key && index.semantic) {
  const embedder = new GeminiEmbedder({ apiKey: key });
  const vectors = await embedder.embed(
    SECTOR_QUERIES.map((q) => q.query),
    "RETRIEVAL_QUERY",
  );
  hybrid = evaluateSectors(
    index,
    new Map(SECTOR_QUERIES.map((q, i) => [q.query, vectors[i] ?? []])),
  );
}

const lines = [
  `# Retrieval evaluation, ${new Date().toISOString().slice(0, 10)}`,
  "",
  `Index: ${String(index.companies.length)} companies, built ${index.built}.`,
  "",
  "## Finding a company by name (200 random active companies)",
  "",
  "| Query style | Recall@1 | Recall@5 | MRR |",
  "|---|---|---|---|",
  ...Object.entries(names).map(
    ([v, s]) => `| ${v} | ${pct(s.recallAt1)} | ${pct(s.recallAt5)} | ${s.mrr.toFixed(3)} |`,
  ),
  "",
  "## Finding companies by sector, in plain words (25 queries)",
  "",
  "| Search | Precision@5 | Top-1 in sector |",
  "|---|---|---|",
  `| Lexical only | ${pct(lexical.precisionAt5)} | ${pct(lexical.top1)} |`,
  hybrid
    ? `| Hybrid (lexical + sector embeddings, RRF) | ${pct(hybrid.precisionAt5)} | ${pct(hybrid.top1)} |`
    : "| Hybrid | not run (needs GEMINI_API_KEY and data/sectors.json) | |",
  "",
  "| Query | Lexical P@5 | Hybrid P@5 |",
  "|---|---|---|",
  ...lexical.perQuery.map(
    (q, i) =>
      `| ${q.query} | ${pct(q.precisionAt5)} | ${hybrid ? pct(hybrid.perQuery[i]?.precisionAt5 ?? 0) : "-"} |`,
  ),
];
writeFileSync(new URL("../../reports/retrieval.md", import.meta.url), lines.join("\n") + "\n");
console.log(lines.join("\n"));
