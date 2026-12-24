import { GoogleGenAI } from "@google/genai";

/**
 * Text embeddings, for the semantic half of hybrid search. Vectors are
 * L2-normalised so a dot product is the cosine similarity.
 */

export type EmbedTask = "RETRIEVAL_QUERY" | "RETRIEVAL_DOCUMENT";

export interface Embedder {
  readonly model: string;
  readonly dimensions: number;
  embed(texts: readonly string[], task: EmbedTask): Promise<number[][]>;
}

export interface GeminiEmbedModels {
  embedContent(params: {
    model: string;
    contents: string[];
    config: { taskType: string; outputDimensionality: number };
  }): Promise<{ embeddings?: { values?: number[] }[] | undefined }>;
}

export const GEMINI_EMBED_MODEL = "gemini-embedding-001";

export function normalize(v: readonly number[]): number[] {
  const norm = Math.hypot(...v) || 1;
  return v.map((x) => x / norm);
}

export function dot(a: readonly number[], b: readonly number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] ?? 0) * (b[i] ?? 0);
  return s;
}

export class GeminiEmbedder implements Embedder {
  readonly model: string;
  readonly dimensions: number;
  readonly #models: GeminiEmbedModels;

  constructor(options: {
    apiKey: string;
    model?: string;
    dimensions?: number;
    models?: GeminiEmbedModels;
  }) {
    this.model = options.model ?? GEMINI_EMBED_MODEL;
    this.dimensions = options.dimensions ?? 256;
    this.#models = options.models ?? new GoogleGenAI({ apiKey: options.apiKey.trim() }).models;
  }

  async embed(texts: readonly string[], task: EmbedTask): Promise<number[][]> {
    const out: number[][] = [];
    // The API takes up to 100 texts per request.
    for (let i = 0; i < texts.length; i += 100) {
      const res = await this.#models.embedContent({
        model: this.model,
        contents: texts.slice(i, i + 100),
        config: { taskType: task, outputDimensionality: this.dimensions },
      });
      const vectors = res.embeddings ?? [];
      if (vectors.length !== Math.min(100, texts.length - i))
        throw new Error("embedding count does not match input");
      out.push(...vectors.map((e) => normalize(e.values ?? [])));
    }
    return out;
  }
}
