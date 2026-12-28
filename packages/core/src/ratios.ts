import type { LineName } from "./concepts.js";
import type { Filing, Value } from "./filings.js";

/**
 * Financial ratios with their formula and the exact inputs used, so every
 * number can be traced back to a line of a filing. Pure functions, no I/O.
 */

export type RatioName =
  | "currentRatio"
  | "quickRatio"
  | "cashRatio"
  | "debtRatio"
  | "debtToEquity"
  | "grossMargin"
  | "operatingMargin"
  | "netMargin"
  | "roa"
  | "roe"
  | "interestCoverage"
  | "operatingCashFlowToLiabilities"
  | "payableDays"
  | "receivableDays";

export type Unit = "x" | "%" | "d";

export interface Ratio {
  readonly name: RatioName;
  readonly label: string;
  readonly formula: string;
  readonly value: number;
  /** "x" for multiples, "%" for percentages, "d" for days. */
  readonly unit: Unit;
  readonly inputs: Partial<Record<LineName, Value>>;
}

interface Def {
  readonly label: string;
  readonly formula: string;
  readonly unit: Unit;
  readonly needs: readonly LineName[];
  readonly compute: (v: Record<LineName, number>) => number;
}

export const RATIOS: Record<RatioName, Def> = {
  currentRatio: {
    label: "Liquidez corriente",
    formula: "Activos corrientes ÷ Pasivos corrientes",
    unit: "x",
    needs: ["currentAssets", "currentLiabilities"],
    compute: (v) => v.currentAssets / v.currentLiabilities,
  },
  quickRatio: {
    label: "Prueba ácida",
    formula: "(Activos corrientes − Inventarios) ÷ Pasivos corrientes",
    unit: "x",
    needs: ["currentAssets", "inventories", "currentLiabilities"],
    compute: (v) => (v.currentAssets - v.inventories) / v.currentLiabilities,
  },
  cashRatio: {
    label: "Liquidez inmediata",
    formula: "Efectivo ÷ Pasivos corrientes",
    unit: "x",
    needs: ["cash", "currentLiabilities"],
    compute: (v) => v.cash / v.currentLiabilities,
  },
  debtRatio: {
    label: "Endeudamiento",
    formula: "Pasivos totales ÷ Activos totales",
    unit: "%",
    needs: ["totalLiabilities", "totalAssets"],
    compute: (v) => (v.totalLiabilities / v.totalAssets) * 100,
  },
  debtToEquity: {
    label: "Apalancamiento",
    formula: "Pasivos totales ÷ Patrimonio",
    unit: "x",
    needs: ["totalLiabilities", "equity"],
    compute: (v) => v.totalLiabilities / v.equity,
  },
  grossMargin: {
    label: "Margen bruto",
    formula: "Ganancia bruta ÷ Ingresos",
    unit: "%",
    needs: ["grossProfit", "revenue"],
    compute: (v) => (v.grossProfit / v.revenue) * 100,
  },
  operatingMargin: {
    label: "Margen operacional",
    formula: "Ganancia operacional ÷ Ingresos",
    unit: "%",
    needs: ["operatingProfit", "revenue"],
    compute: (v) => (v.operatingProfit / v.revenue) * 100,
  },
  netMargin: {
    label: "Margen neto",
    formula: "Ganancia neta ÷ Ingresos",
    unit: "%",
    needs: ["netIncome", "revenue"],
    compute: (v) => (v.netIncome / v.revenue) * 100,
  },
  roa: {
    label: "Rentabilidad del activo (ROA)",
    formula: "Ganancia neta ÷ Activos totales",
    unit: "%",
    needs: ["netIncome", "totalAssets"],
    compute: (v) => (v.netIncome / v.totalAssets) * 100,
  },
  roe: {
    label: "Rentabilidad del patrimonio (ROE)",
    formula: "Ganancia neta ÷ Patrimonio",
    unit: "%",
    needs: ["netIncome", "equity"],
    compute: (v) => (v.netIncome / v.equity) * 100,
  },
  interestCoverage: {
    label: "Cobertura de intereses",
    formula: "Ganancia operacional ÷ Costos financieros",
    unit: "x",
    needs: ["operatingProfit", "financeCosts"],
    compute: (v) => v.operatingProfit / v.financeCosts,
  },
  operatingCashFlowToLiabilities: {
    label: "Flujo operativo sobre pasivo corriente",
    formula: "Flujo de caja operativo ÷ Pasivos corrientes",
    unit: "x",
    needs: ["operatingCashFlow", "currentLiabilities"],
    compute: (v) => v.operatingCashFlow / v.currentLiabilities,
  },
  payableDays: {
    label: "Cuentas por pagar, en días de costo",
    formula: "Cuentas por pagar ÷ Costo de ventas × 365",
    unit: "d",
    needs: ["payables", "costOfSales"],
    compute: (v) => (v.payables / v.costOfSales) * 365,
  },
  receivableDays: {
    label: "Cuentas por cobrar, en días de venta",
    formula: "Cuentas por cobrar ÷ Ingresos × 365",
    unit: "d",
    needs: ["receivables", "revenue"],
    compute: (v) => (v.receivables / v.revenue) * 365,
  },
};

/** Round for display and for grounding checks: 2 decimals for multiples, 1 for percentages, none for days. */
export function round(value: number, unit: Unit): number {
  const f = unit === "x" ? 100 : unit === "%" ? 10 : 1;
  return Math.round(value * f) / f;
}

/**
 * Every ratio the filing has inputs for. A ratio is skipped when an input is
 * missing or its denominator is zero. Ratios over equity are skipped when it is
 * negative, where they mean nothing.
 */
export function ratios(filing: Filing): Ratio[] {
  const out: Ratio[] = [];
  for (const [name, def] of Object.entries(RATIOS) as [RatioName, Def][]) {
    const inputs: Partial<Record<LineName, Value>> = {};
    const values = {} as Record<LineName, number>;
    let ok = true;
    for (const n of def.needs) {
      const v = filing.lines[n];
      if (!v) {
        ok = false;
        break;
      }
      inputs[n] = v;
      values[n] = v.value;
    }
    if (!ok) continue;
    // A holding with almost no sales would "pay" in thousands of days: the ratio says nothing there.
    if (def.unit === "d") {
      const days = def.compute(values);
      if (!(days >= 0 && days <= 730)) continue;
    }
    if ((name === "roe" || name === "debtToEquity") && values.equity <= 0) continue;
    const value = def.compute(values);
    if (!Number.isFinite(value)) continue;
    out.push({
      name,
      label: def.label,
      formula: def.formula,
      unit: def.unit,
      value: round(value, def.unit),
      inputs,
    });
  }
  return out;
}

/** Whether `previous` closes exactly one year before `current`. Companies can skip years. */
export function consecutive(current: Filing, previous: Filing | undefined): previous is Filing {
  return (
    previous !== undefined &&
    Number(current.cutoff.slice(0, 4)) - Number(previous.cutoff.slice(0, 4)) === 1
  );
}

/** Year-over-year change of a line, in percent. Null when the year before was not filed. */
export function growth(
  current: Filing,
  previous: Filing | undefined,
  line: LineName,
): number | null {
  if (!consecutive(current, previous)) return null;
  const a = current.lines[line]?.value;
  const b = previous.lines[line]?.value;
  if (a === undefined || b === undefined || b === 0) return null;
  return Math.round(((a - b) / Math.abs(b)) * 1000) / 10;
}
