// Embed one description per CIIU sector found in the company index.
// Usage: GEMINI_API_KEY=... node scripts/embed-sectors.mjs
// Writes data/sectors.json. ~470 texts in 5 requests: well inside the free tier.
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { GoogleGenAI } from "@google/genai";

const MODEL = "gemini-embedding-001";
const DIMENSIONS = 256;
const key = process.env.GEMINI_API_KEY;
if (!key) throw new Error("Set GEMINI_API_KEY");

const index = JSON.parse(
  gunzipSync(readFileSync(new URL("../data/companies.json.gz", import.meta.url))).toString("utf8"),
);
const col = (n) => index.columns.indexOf(n);
const sectors = new Map();
for (const row of index.rows) {
  const code = row[col("ciiu")];
  if (code && !sectors.has(code)) sectors.set(code, row[col("sector")]);
}

// Same repair the core applies; good enough for embedding text.
const repair = (t) =>
  t
    .replace(/i\uFFFDn\b/g, "ión")
    .replace(/\uFFFDn\b/g, "ón")
    .replace(/\uFFFDas?\b/g, (m) => (m.endsWith("s") ? "ías" : "ía"))
    .replace(/\uFFFD/g, "");

const ai = new GoogleGenAI({ apiKey: key });
const entries = [...sectors.entries()].sort();
const norm = (v) => {
  const n = Math.hypot(...v) || 1;
  return v.map((x) => Math.round((x / n) * 1e4) / 1e4);
};
const out = [];
for (let i = 0; i < entries.length; i += 100) {
  const batch = entries.slice(i, i + 100);
  const res = await ai.models.embedContent({
    model: MODEL,
    // The section letter (A agriculture, C manufacturing, H transport...) helps disambiguate.
    contents: batch.map(([code, label]) => `Sector económico CIIU ${code}: ${repair(label)}`),
    config: { taskType: "RETRIEVAL_DOCUMENT", outputDimensionality: DIMENSIONS },
  });
  res.embeddings.forEach((e, j) => {
    const [code, label] = batch[j];
    out.push({ ciiu: code, label: repair(label), vector: norm(e.values) });
  });
  process.stderr.write(`${out.length}/${entries.length}\r`);
}
writeFileSync(
  new URL("../data/sectors.json", import.meta.url),
  JSON.stringify({ model: MODEL, dimensions: DIMENSIONS, sectors: out }),
);
console.log(`\n${out.length} sectors embedded`);
