import "server-only";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import {
  GeminiEmbedder,
  GeminiLlm,
  LiveData,
  withRetry,
  type Llm,
  type Tracer,
} from "@duediligente/ai";
import {
  CompanyIndex,
  Socrata,
  Supersociedades,
  type IndexFile,
  type SectorVectors,
} from "@duediligente/core";
import type { TraceInfo } from "@/lib/types";

/*
 * One index and one data source per serverless instance, created on first use.
 * Loading 44,499 companies takes about a second and is reused after that.
 */

let data: LiveData | null = null;

function dataDir(): string {
  return join(process.cwd(), "data");
}

export function getData(): LiveData {
  if (data) return data;
  const file = JSON.parse(
    gunzipSync(readFileSync(join(dataDir(), "companies.json.gz"))).toString("utf8"),
  ) as IndexFile;
  const index = new CompanyIndex(file);
  const sectors = join(dataDir(), "sectors.json");
  if (existsSync(sectors))
    index.withSectors(JSON.parse(readFileSync(sectors, "utf8")) as SectorVectors);
  const key = process.env.GEMINI_API_KEY;
  const token = process.env.SOCRATA_APP_TOKEN;
  data = new LiveData(
    index,
    new Supersociedades(new Socrata(token ? { appToken: token } : {})),
    key ? new GeminiEmbedder({ apiKey: key }) : null,
  );
  return data;
}

export function getLlm(): Llm | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  const model = process.env.GEMINI_MODEL;
  return withRetry(new GeminiLlm({ apiKey, ...(model ? { model } : {}) }), { retries: 2 });
}

export function traceInfo(llm: Llm, tracer: Tracer): TraceInfo {
  const s = tracer.summary();
  return {
    model: `${llm.provider}/${llm.model}`,
    calls: s.calls,
    inputTokens: s.inputTokens,
    outputTokens: s.outputTokens,
    latencyMs: Math.round(s.latencyMs),
    costUsd: s.costUsd,
  };
}
