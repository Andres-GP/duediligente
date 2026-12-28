// Copy the committed index into the app so serverless functions can read it
// from their own directory (outputFileTracingIncludes ships ./data).
import { cpSync, existsSync, mkdirSync } from "node:fs";

const from = new URL("../../../packages/core/data/", import.meta.url);
const to = new URL("../data/", import.meta.url);
mkdirSync(to, { recursive: true });
for (const file of ["companies.json.gz", "sectors.json", "insolvency.json.gz", "benchmarks.json"]) {
  if (existsSync(new URL(file, from))) cpSync(new URL(file, from), new URL(file, to));
}
