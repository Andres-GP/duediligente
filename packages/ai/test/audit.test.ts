import { describe, expect, it } from "vitest";
import { numbersIn, runAgent, ungroundedNumbers, type DataSource } from "../src/index.js";
import { ScriptedLlm } from "./fake.js";

const data: DataSource = {
  search: () => Promise.reject(new Error("unused")),
  filings: () => Promise.resolve([]),
  profile: () => Promise.resolve(null),
};

describe("number guardrail", () => {
  it("matches a negative figure written with or without its sign", () => {
    const grounded = numbersIn({ growth: -12.4 });
    expect(ungroundedNumbers("Cayó 12,4 %, es decir -12,4 %", grounded)).toEqual([]);
  });

  it("lets the answer repeat a number from the question, and only that", async () => {
    const llm = new ScriptedLlm(["A 90 días, sí."]);
    const r = await runAgent(llm, data, "¿Le darías crédito a 90 días?");
    expect(r.grounded).toBe(true);
    expect(llm.requests).toHaveLength(1);
    const bad = await runAgent(new ScriptedLlm(["Vende 75.", "Vende 75."]), data, "¿90 días?");
    expect(bad.ungrounded).toEqual(["75"]);
  });
});
