import { describe, expect, it } from "vitest";
import { change, remember, severity, toCsv, type PortfolioRow } from "@/lib/portfolio";

const row = (over: Partial<PortfolioRow> = {}): PortfolioRow => ({
  nit: "900000001",
  name: "ACME S.A.S.",
  level: "good",
  insolvency: null,
  group: 1,
  groups: 6,
  per100: 1.1,

  year: 2025,
  notes: [],
  ...over,
});

describe("portfolio", () => {
  it("sorts liquidation over any risk score", () => {
    const bad = row({ insolvency: { kind: "liquidation", current: true }, group: null });
    expect(severity(bad)).toBeGreaterThan(severity(row({ group: 5, level: "alert" })));
    expect(severity(row({ insolvency: { kind: "liquidation", current: false } }))).toBe(10);
  });

  it("reports what changed since last time", () => {
    const before = remember([row()]);
    expect(change(row(), before)).toBeNull();
    expect(change(row({ level: "watch" }), before)).toBeNull();
    expect(change(row({ group: 3 }), before)).toBe("worse");
    expect(change(row({ group: 0 }), before)).toBe("better");
    expect(change(row({ insolvency: { kind: "agreement", current: true } }), before)).toBe(
      "insolvent",
    );
    expect(change(row({ nit: "900000002" }), before)).toBeNull();
  });

  it("writes a CSV Excel can open, without running formulas", () => {
    const csv = toCsv([row({ name: '=HYPERLINK("x")' })], () => "Sana");
    expect(csv.startsWith("\uFEFFNIT;")).toBe(true);
    expect(csv).toContain(`"'=HYPERLINK(""x"")";Sana;1,1;2025`);
  });
});
