import { describe, expect, it } from "vitest";
import { dot, GeminiEmbedder, normalize, type GeminiEmbedModels } from "../src/embed.js";

describe("GeminiEmbedder", () => {
  it("batches by 100, passes the task and normalises", async () => {
    const calls: number[] = [];
    const models: GeminiEmbedModels = {
      embedContent: (p) => {
        calls.push(p.contents.length);
        expect(p.config).toEqual({ taskType: "RETRIEVAL_DOCUMENT", outputDimensionality: 4 });
        return Promise.resolve({ embeddings: p.contents.map(() => ({ values: [3, 4, 0, 0] })) });
      },
    };
    const e = new GeminiEmbedder({ apiKey: "k", dimensions: 4, models });
    const out = await e.embed(
      Array.from({ length: 150 }, (_, i) => String(i)),
      "RETRIEVAL_DOCUMENT",
    );
    expect(calls).toEqual([100, 50]);
    expect(out[0]).toEqual([0.6, 0.8, 0, 0]);
    expect(e.model).toBe("gemini-embedding-001");
  });

  it("rejects a short response", async () => {
    const e = new GeminiEmbedder({
      apiKey: "k",
      models: { embedContent: () => Promise.resolve({}) },
    });
    await expect(e.embed(["a"], "RETRIEVAL_QUERY")).rejects.toThrow("count");
    expect(new GeminiEmbedder({ apiKey: "k" }).dimensions).toBe(256);
  });

  it("computes cosine on normalised vectors", () => {
    expect(dot(normalize([1, 0]), normalize([1, 1]))).toBeCloseTo(Math.SQRT1_2);
    expect(normalize([0, 0])).toEqual([0, 0]);
    expect(dot([1], [])).toBe(0);
  });
});
