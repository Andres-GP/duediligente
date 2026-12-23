import type { Llm } from "@duediligente/ai";
import type { Filing } from "@duediligente/core";
import { describe, expect, it } from "vitest";
import { buildCases, evaluateAnswers, mentions } from "../src/answers.js";
import { loadIndex } from "../src/data.js";
import {
  evaluateNames,
  evaluateSectors,
  mulberry32,
  nameQueries,
  scoreRanks,
} from "../src/retrieval.js";

const index = loadIndex();

/*
 * Regression gate on the real index. Thresholds sit a little below the latest
 * run (see reports/retrieval.md): a change that makes search worse fails CI.
 */
describe("retrieval gate", () => {
  const names = evaluateNames(index, nameQueries(index, 7, 200));

  it("finds companies by exact name, casual name and NIT", () => {
    expect(names.exact.recallAt1).toBeGreaterThanOrEqual(0.98);
    expect(names.casual.recallAt1).toBeGreaterThanOrEqual(0.98);
    expect(names.nit.recallAt1).toBe(1);
  });

  it("survives typos and partial names", () => {
    expect(names.typo.recallAt5).toBeGreaterThanOrEqual(0.9);
    expect(names.partial.recallAt5).toBeGreaterThanOrEqual(0.85);
  });

  it("keeps lexical sector search from regressing", () => {
    expect(evaluateSectors(index, null).precisionAt5).toBeGreaterThanOrEqual(0.6);
  });
});

describe("helpers", () => {
  it("scores ranks", () => {
    expect(scoreRanks([1, 2, null, 6])).toEqual({
      queries: 4,
      recallAt1: 0.25,
      recallAt5: 0.5,
      mrr: (1 + 0.5 + 1 / 6) / 4,
    });
    expect(scoreRanks([]).mrr).toBe(0);
  });

  it("is deterministic", () => {
    expect(mulberry32(1)()).toBe(mulberry32(1)());
    expect(nameQueries(index, 3, 5)).toEqual(nameQueries(index, 3, 5));
  });

  it("matches figures in answers at display precision", () => {
    expect(mentions("La liquidez fue de 1,52 veces.", 1.52)).toBe(true);
    expect(mentions("Endeudamiento del 63,4 %", 63.4)).toBe(true);
    expect(mentions("Endeudamiento del 61 %", 63.4)).toBe(false);
  });
});

describe("answer evaluation harness", () => {
  const filing: Filing = {
    cutoff: "2024-12-31",
    filing: "2025-01-000001",
    entryPoint: "x",
    lines: {
      currentAssets: { value: 3, concept: "", filing: "2025-01-000001" },
      currentLiabilities: { value: 2, concept: "", filing: "2025-01-000001" },
    },
  };

  it("builds cases from filings, skipping companies without the needed lines", () => {
    const cases = buildCases([
      { nit: "1", name: "A", filings: [filing] },
      { nit: "2", name: "B", filings: [filing] },
      { nit: "3", name: "C", filings: [] },
    ]);
    expect(cases).toHaveLength(1);
    expect(cases[0]).toMatchObject({
      ratio: "currentRatio",
      expected: 1.5,
      filing: "2025-01-000001",
    });
    expect(cases[0]?.question).toContain("2024");
  });

  it("scores an agent run with the judge, and records failures", async () => {
    const script: (string | { name: string; args: Record<string, unknown> })[] = [
      { name: "company_report", args: { nit: "900111111" } },
      "La liquidez corriente de A en 2024 fue 1,5 (radicado 2025-01-000001).",
      JSON.stringify({ faithful: true, answers_question: true, clarity: 5, issues: [] }),
    ];
    const llm: Llm = {
      provider: "fake",
      model: "m",
      generate: () => {
        const next = script.shift();
        if (next === undefined) return Promise.reject(new Error("quota"));
        const usage = { inputTokens: 1, outputTokens: 1 };
        return Promise.resolve(
          typeof next === "string"
            ? { text: next, toolCalls: [], usage }
            : { text: "", toolCalls: [next], usage },
        );
      },
    };
    const data = {
      search: () => Promise.reject(new Error("unused")),
      filings: () => Promise.resolve([filing]),
      profile: () => Promise.resolve(null),
    };
    const [c] = buildCases([{ nit: "1", name: "A", filings: [filing] }]);
    if (!c) throw new Error("no case");
    const { results, tracer } = await evaluateAnswers(llm, llm, data, [c, c]);
    expect(results[0]).toMatchObject({
      correctNumber: true,
      correctCitation: true,
      grounded: true,
    });
    expect(results[0]?.verdict?.clarity).toBe(5);
    expect(results[1]?.error).toBe("quota");
    expect(tracer.summary().calls).toBeGreaterThan(2);
  });
});
