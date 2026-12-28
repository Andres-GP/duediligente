import { describe, expect, it } from "vitest";
import {
  InsolvencyIndex,
  Socrata,
  Supersociedades,
  assess,
  checkDigit,
  division,
  features,
  findNits,
  insolvencyRate,
  place,
  ratios,
  risk,
  score,
  type Filing,
  type LineName,
  type RiskModel,
  type SectorStats,
} from "../src/index.js";

const filing = (year: number, lines: Partial<Record<LineName, number>>): Filing => ({
  cutoff: `${String(year)}-12-31`,
  filing: `${String(year + 1)}-01-000001`,
  entryPoint: "NIIF Pymes - Individual",
  lines: Object.fromEntries(
    Object.entries(lines).map(([k, value]) => [k, { value, concept: k, filing: "f" }]),
  ),
});

/** Made up. The real weights are not in the repository. */
const model: RiskModel = {
  version: "test",
  horizonMonths: 24,
  intercept: -1,
  features: {
    debtRatio: { edges: [0.5, 0.8], points: [-1, 0, 1], missing: 0, average: 0 },
    netReturn: { edges: [0], points: [1, -1], missing: 0.5, average: 0 },
  },
  cuts: [-2, 0],
  groups: [
    { share: 0.5, companies: 1000, cases: 2, rate: 0.002 },
    { share: 0.4, companies: 800, cases: 8, rate: 0.01 },
    { share: 0.1, companies: 200, cases: 30, rate: 0.15 },
  ],
};

const weak = filing(2025, { totalAssets: 100, totalLiabilities: 90, revenue: 50, netIncome: -5 });
const strong = filing(2025, { totalAssets: 100, totalLiabilities: 20, revenue: 50, netIncome: 5 });

describe("risk", () => {
  it("puts a weak company in the riskiest group and says why", () => {
    const r = risk(model, [weak]);
    expect(r).toMatchObject({ group: 2, per100: 15, average100: 2, year: 2025 });
    expect(r?.raises.map((d) => d.feature)).toEqual(["debtRatio", "netReturn"]);
    expect(r?.lowers).toEqual([]);
  });

  it("puts a strong one in the safest", () => {
    const r = risk(model, [strong]);
    expect(r?.group).toBe(0);
    expect(r?.lowers.map((d) => d.label)).toContain("Poca deuda para sus activos");
  });

  it("uses the range that starts at the edge, like the training code", () => {
    const x = features(filing(2025, { totalAssets: 100, totalLiabilities: 50, revenue: 1 }));
    if (!x) throw new Error("no features");
    expect(score(model, x)).toBe(-1 + 0 + 0.5);
  });

  it("does not explain with a figure the company did not report", () => {
    const r = risk(model, [filing(2025, { totalAssets: 100, totalLiabilities: 90, revenue: 50 })]);
    expect(r?.raises.map((d) => d.feature)).toEqual(["debtRatio"]);
  });

  it("says nothing without assets, revenue or filings", () => {
    expect(risk(model, [])).toBeNull();
    expect(risk(model, [filing(2025, { totalAssets: 100 })])).toBeNull();
    expect(risk(model, [filing(2025, { totalAssets: 0, revenue: 1 })])).toBeNull();
  });

  it("compares growth with the year before only", () => {
    const now = filing(2025, { totalAssets: 100, revenue: 150, equity: 40 });
    const before = { totalAssets: 80, revenue: 100, equity: 20 };
    expect(features(now, filing(2024, before))).toMatchObject({
      revenueGrowth: 0.5,
      equityGrowth: 0.25,
    });
    expect(features(now, filing(2023, before))?.revenueGrowth).toBeNull();
  });
});

describe("insolvency", () => {
  const index = new InsolvencyIndex({
    source: "test",
    asOf: "2026-12",
    rows: [
      ["900000001", "L", "2025-03", "2026-12"],
      ["900000002", "A", "2020", "2024-06"],
      ["900000003", "?", "", "2026-12"],
    ],
  });

  it("tells an open case from one that left the list", () => {
    expect(index.size).toBe(2);
    expect(index.byNit("900000001")).toMatchObject({ kind: "liquidation", current: true });
    expect(index.byNit("900000002")).toMatchObject({ kind: "agreement", current: false });
    expect(index.byNit("900000009")).toBeNull();
  });

  it("outranks good figures, even without recent filings", () => {
    const insolvency = index.byNit("900000001");
    expect(assess([strong], null, { insolvency })).toMatchObject({ level: "alert" });
    expect(assess([], null, { insolvency })).toMatchObject({ level: "alert" });
    expect(assess([strong], null, { insolvency: index.byNit("900000002") }).level).toBe(
      assess([strong], null).level,
    );
  });

  it("raises the level of a company in the riskiest groups", () => {
    const signal = assess([weak], null, { risk: risk(model, [weak]) }).signals.find(
      (s) => s.id === "risk",
    );
    expect(signal?.level).toBe("alert");
    expect(signal?.detail).toContain("15 entraron");
  });
});

describe("sectors", () => {
  const stats = {
    n: 100,
    active: 400,
    insolvent24m: 5,
    highRisk: 0.1,
    q: { currentRatio: [1, 2, 3] },
  } as unknown as SectorStats;

  it("reads the division and places a value in it", () => {
    expect(division("G4661 - Comercio")).toBe("G46");
    expect(division(null)).toBeNull();
    expect(place(stats, "currentRatio", 0.5)).toBe("low");
    expect(place(stats, "currentRatio", 2.5)).toBe("middle");
    expect(place(stats, "currentRatio", 4)).toBe("high");
    expect(insolvencyRate(stats)).toBe(12.5);
    expect(insolvencyRate({ ...stats, active: 0 })).toBe(0);
  });
});

describe("payment days", () => {
  it("estimates them and drops the absurd ones", () => {
    const days = (payables: number) =>
      ratios(filing(2025, { payables, costOfSales: 365 })).find((r) => r.name === "payableDays");
    expect(days(60)).toMatchObject({ value: 60, unit: "d" });
    expect(days(5000)).toBeUndefined();
  });
});

describe("findNits", () => {
  it("knows the DIAN check digit", () => {
    expect(checkDigit("860005224")).toBe(6);
    expect(checkDigit("890903938")).toBe(8);
  });

  it("reads the ways people write a NIT", () => {
    expect(findNits("860.005.224-6\n890903938 - 8;8600052246\n900 123 456")).toEqual([
      "860005224",
      "890903938",
      "900123456",
    ]);
  });

  it("ignores phones, personal ids and amounts", () => {
    expect(findNits("3001234567 1020304050 $ 1.860.005.224 52.123.456 8600052240")).toEqual([]);
  });
});

describe("filingsOf", () => {
  it("asks for the whole list at once and splits the answer", async () => {
    const urls: string[] = [];
    const row = (nit: string, valor: string) => ({
      nit,
      numero_radicado: "2026-01-000001",
      punto_entrada: "40 NIIF Pymes - Individuales",
      fecha_corte: "2025-12-31T00:00:00.000",
      concepto: "Total de activos",
      periodo: "Periodo Actual",
      valor,
    });
    const source = new Supersociedades(
      new Socrata({
        fetch: (url) => {
          urls.push(decodeURIComponent(url));
          const rows = url.includes("pfdp-zks5") ? [row("900000001", "10")] : [];
          return Promise.resolve(new Response(JSON.stringify(rows)));
        },
      }),
    );
    const out = await source.filingsOf(["900000001", "900000002"]);
    expect(urls).toHaveLength(3);
    expect(urls[0]).toContain("nit+in+('900000001','900000002')");
    expect(out.get("900000001")?.[0]?.lines.totalAssets?.value).toBe(10);
    expect(out.get("900000002")).toEqual([]);
    expect((await source.filingsOf([])).size).toBe(0);
    await expect(source.filingsOf(["x' OR 1=1"])).rejects.toThrow("invalid NIT");
  });
});
