import { describe, expect, it } from "vitest";
import {
  assess,
  conceptKey,
  growth,
  isCurrent,
  number,
  ratios,
  repair,
  fold,
  toFilings,
  toProfile,
} from "../src/index.js";
import { HEALTHY, filing, rows } from "./fixtures.js";

describe("text", () => {
  it("repairs accents lost to U+FFFD and keeps case", () => {
    expect(repair("Fabricaci\uFFFDn de art\uFFFDculos")).toBe("Fabricación de artículos");
    expect(repair("CONSTRUCCI\uFFFDN")).toBe("CONSTRUCCIÓN");
    expect(repair("Compa\uFFFD\uFFFDa de m\uFFFDsica")).toBe("Compañía de música");
    expect(repair("panader\uFFFDa")).toBe("panadería");
    expect(repair("x\uFFFDz")).toBe("x·z");
    expect(repair("sin cambios")).toBe("sin cambios");
  });

  it("folds for matching", () => {
    expect(fold("  Construcción, S.A.S. ")).toBe("construccion s a s");
    expect(conceptKey("Raz\uFFFDn social")).toBe(conceptKey("Razón social"));
  });
});

describe("filings", () => {
  it("groups rows by year-end and maps concepts despite broken accents", () => {
    const [f] = toFilings(rows("2024-12-31", HEALTHY));
    expect(f?.cutoff).toBe("2024-12-31");
    expect(f?.entryPoint).toBe("NIIF Plenas - Individual Grupo 1");
    expect(f?.lines.netIncome?.value).toBe(180);
    expect(f?.lines.operatingProfit?.filing).toBe("2024-01-000001");
  });

  it("prefers individual statements, skips comparatives and interim cuts", () => {
    const out = toFilings([
      ...rows(
        "2024-12-31",
        { "Total de activos": 999 },
        { punto_entrada: "11 NIIF Plenas - Consolidado" },
      ),
      ...rows("2024-12-31", { "Total de activos": 1000 }),
      ...rows("2024-12-31", { "Total de activos": 1 }, { periodo: "Periodo Anterior" }),
      ...rows("2024-06-30", { "Total de activos": 5 }),
      ...rows(
        "2023-12-31",
        { "Total de activos": 900, "Concepto raro": 1 },
        { periodo: "2023-dic-31" },
      ),
      ...rows("2022-12-31", { "Total de activos": 1 }, { valor: "n/a" }),
    ]);
    expect(out.map((f) => [f.cutoff, f.lines.totalAssets?.value])).toEqual([
      ["2024-12-31", 1000],
      ["2023-12-31", 900],
    ]);
  });

  it("reads periods and numbers", () => {
    expect(isCurrent("2019-dic-31", "2019-12-31")).toBe(true);
    expect(isCurrent("2018-dic-31", "2019-12-31")).toBe(false);
    expect(isCurrent("raro", "2019-12-31")).toBe(false);
    expect(isCurrent(undefined, "2019-12-31")).toBe(false);
    expect(number(" ")).toBeNull();
    expect(number("12.5")).toBe(12.5);
  });

  it("builds a profile from the latest cover page", () => {
    const cover = [
      {
        fecha_corte: "2024-12-31T00:00:00.000",
        concepto: "Raz\uFFFDn social de la sociedad",
        valor: "ACME SAS",
      },
      {
        fecha_corte: "2024-12-31T00:00:00.000",
        concepto: "Clasificaci\uFFFDn Industrial Internacional Uniforme Versi\uFFFDn 4 A.C",
        valor: "H4923 - Transporte",
      },
      { fecha_corte: "2024-12-31T00:00:00.000", concepto: "Estado actual", valor: "ACTIVA" },
      {
        fecha_corte: "2020-12-31T00:00:00.000",
        concepto: "Estado actual",
        valor: "EN LIQUIDACION",
      },
    ];
    const p = toProfile("900111111", cover);
    expect(p).toMatchObject({
      name: "ACME SAS",
      status: "ACTIVA",
      ciiu: "H4923 - Transporte",
      lastCutoff: "2024-12-31",
      city: null,
    });
    expect(toProfile("1", [])).toBeNull();
  });
});

describe("ratios", () => {
  const f = filing("2024-12-31", {
    totalAssets: 1000,
    currentAssets: 600,
    currentLiabilities: 300,
    totalLiabilities: 400,
    equity: 600,
    cash: 100,
    inventories: 150,
    revenue: 2000,
    grossProfit: 800,
    operatingProfit: 300,
    financeCosts: 50,
    netIncome: 180,
    operatingCashFlow: 220,
  });

  it("computes every ratio with its inputs", () => {
    const r = Object.fromEntries(ratios(f).map((x) => [x.name, x.value]));
    expect(r).toEqual({
      currentRatio: 2,
      quickRatio: 1.5,
      cashRatio: 0.33,
      debtRatio: 40,
      debtToEquity: 0.67,
      grossMargin: 40,
      operatingMargin: 15,
      netMargin: 9,
      roa: 18,
      roe: 30,
      interestCoverage: 6,
      operatingCashFlowToLiabilities: 0.73,
    });
    expect(ratios(f)[0]?.inputs.currentAssets?.filing).toBe("2024-12-31-F");
  });

  it("skips ratios with missing inputs, zero denominators or negative equity", () => {
    const names = ratios(
      filing("2024-12-31", {
        netIncome: -5,
        equity: -10,
        totalLiabilities: 20,
        currentAssets: 1,
        currentLiabilities: 0,
      }),
    ).map((r) => r.name);
    expect(names).toEqual([]);
  });

  it("computes growth", () => {
    expect(
      growth(
        filing("2024-12-31", { revenue: 120 }),
        filing("2023-12-31", { revenue: 100 }),
        "revenue",
      ),
    ).toBe(20);
    expect(growth(filing("2024-12-31", { revenue: 120 }), undefined, "revenue")).toBeNull();
    expect(
      growth(
        filing("2024-12-31", { revenue: 120 }),
        filing("2023-12-31", { revenue: 0 }),
        "revenue",
      ),
    ).toBeNull();
  });
});

describe("signals", () => {
  it("flags a company in trouble", () => {
    const last = filing("2024-12-31", {
      equity: -10,
      currentAssets: 50,
      currentLiabilities: 100,
      totalLiabilities: 900,
      totalAssets: 890,
      netIncome: -20,
      revenue: 70,
      operatingProfit: 10,
      financeCosts: 20,
    });
    const prev = filing("2023-12-31", { netIncome: -5, revenue: 100 });
    const h = assess([last, prev], {
      nit: "1",
      name: "X",
      status: "EN LIQUIDACION",
      ciiu: null,
      department: null,
      city: null,
      legalForm: null,
      activity: null,
      auditorOpinion: "Con salvedades",
      lastCutoff: null,
    });
    expect(h.level).toBe("alert");
    expect(h.signals.map((s) => s.id)).toEqual([
      "negative-equity",
      "low-liquidity",
      "high-debt",
      "repeated-losses",
      "revenue-drop",
      "interest-coverage",
      "auditor",
      "status",
    ]);
  });

  it("recognises a healthy one", () => {
    const good = (y: string) =>
      filing(y, { currentAssets: 300, currentLiabilities: 100, netIncome: 10, revenue: 100 });
    const h = assess([good("2024-12-31"), good("2023-12-31"), good("2022-12-31")], null);
    expect(h.level).toBe("good");
    expect(h.signals.map((s) => s.id)).toEqual(["liquidity-ok", "profitable"]);
  });

  it("handles single losses, cash burn and no data", () => {
    expect(
      assess([filing("2024-12-31", { netIncome: -1 })], null).signals.map((s) => s.id),
    ).toEqual(["loss"]);
    expect(
      assess([filing("2024-12-31", { netIncome: 5, operatingCashFlow: -3 })], null).signals.map(
        (s) => s.id,
      ),
    ).toEqual(["cash-vs-profit"]);
    expect(assess([], null)).toEqual({ signals: [], level: "watch" });
  });
});
