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
  InsolvencyIndex,
  Socrata,
  Supersociedades,
  type BenchmarkFile,
  type IndexFile,
  type InsolvencyFile,
  type RiskModel,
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

let insolvencies: InsolvencyIndex | null = null;
let benchmarks: BenchmarkFile | null = null;

export function getInsolvencies(): InsolvencyIndex {
  insolvencies ??= new InsolvencyIndex(
    JSON.parse(
      gunzipSync(readFileSync(join(dataDir(), "insolvency.json.gz"))).toString("utf8"),
    ) as InsolvencyFile,
  );
  return insolvencies;
}

export function getBenchmarks(): BenchmarkFile {
  benchmarks ??= JSON.parse(
    readFileSync(join(dataDir(), "benchmarks.json"), "utf8"),
  ) as BenchmarkFile;
  return benchmarks;
}

/** The weights live in RISK_MODEL (base64 JSON), outside the repository. Without them the app hides the score. */
function riskModel(): RiskModel | null {
  const raw = process.env.RISK_MODEL;
  if (!raw) return null;
  try {
    return JSON.parse(Buffer.from(raw, "base64").toString("utf8")) as RiskModel;
  } catch {
    console.error("RISK_MODEL is not valid base64 JSON: the risk score is off");
    return null;
  }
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
    { riskModel: riskModel(), insolvencies: getInsolvencies() },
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
