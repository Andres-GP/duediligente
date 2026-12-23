import { describe, expect, it } from "vitest";
import { formatCop } from "../src/index.js";

describe("formatCop", () => {
  it("formats thousands of pesos with Colombian scale names", () => {
    expect(formatCop(13_553_691_762)).toBe("$13,55 billones");
    expect(formatCop(-2_500_000)).toBe("-$2,5 mil millones");
    expect(formatCop(4_200)).toBe("$4,2 millones");
    expect(formatCop(0.5)).toBe("$500");
  });
});
