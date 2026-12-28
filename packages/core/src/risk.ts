import type { Filing } from "./filings.js";
import { consecutive } from "./ratios.js";

/**
 * Insolvency risk from a scorecard. Each indicator falls in a range, each range adds or removes
 * points, and the total places the company in a group. What we show is the group's history: how
 * many companies with similar figures entered insolvency in the next two years.
 *
 * The code is open; the weights come from outside (see `RiskModel`). Without them there is no score.
 */

export type FeatureName =
  | "debtRatio"
  | "currentRatio"
  | "cashRatio"
  | "retainedToAssets"
  | "operatingReturn"
  | "netReturn"
  | "interestBurden"
  | "turnover"
  | "revenueGrowth"
  | "equityGrowth"
  | "coverage"
  | "receivableDays"
  | "taxesToAssets"
  | "cashFlowToDebt"
  | "size"
  | "inventoryDays";

export type Features = Record<FeatureName, number | null>;

interface Scale {
  /** Upper bounds, exclusive, of every range but the last. */
  readonly edges: readonly number[];
  /** Points for each range: one more than `edges`. Positive means more risk. */
  readonly points: readonly number[];
  readonly missing: number;
  /** Average points across all companies, so a driver is measured against a typical one. */
  readonly average: number;
}

export interface RiskGroup {
  /** Share of all companies in this group. */
  readonly share: number;
  readonly companies: number;
  readonly cases: number;
  /** Share of the group that entered insolvency within the horizon, on years the model had not seen. */
  readonly rate: number;
}

export interface RiskModel {
  readonly version: string;
  readonly horizonMonths: number;
  readonly intercept: number;
  readonly features: Partial<Record<FeatureName, Scale>>;
  /** Scores that separate the groups, ascending. */
  readonly cuts: readonly number[];
  readonly groups: readonly RiskGroup[];
}

export interface Driver {
  readonly feature: FeatureName;
  readonly label: string;
  /** Points over (or under) the average company. */
  readonly points: number;
}

export interface Risk {
  /** 0 is the safest group. */
  readonly group: number;
  readonly groups: number;
  /** Cases per 100 companies in the group. */
  readonly per100: number;
  /** The same, across every company. */
  readonly average100: number;
  readonly horizonMonths: number;
  readonly raises: readonly Driver[];
  readonly lowers: readonly Driver[];
  readonly filing: string;
  readonly year: number;
}

/** Wording for each side: what it says when it raises the risk and when it lowers it. */
const LABELS: Record<FeatureName, readonly [string, string]> = {
  debtRatio: ["Mucha deuda para sus activos", "Poca deuda para sus activos"],
  currentRatio: ["Poca liquidez", "Buena liquidez"],
  cashRatio: ["Poco efectivo para sus deudas cortas", "Bastante efectivo para sus deudas cortas"],
  retainedToAssets: ["Pocas utilidades acumuladas", "Buen colchón de utilidades acumuladas"],
  operatingReturn: ["La operación deja poco", "La operación deja buena ganancia"],
  netReturn: ["Gana poco o pierde plata", "Gana bien para su tamaño"],
  interestBurden: ["Los intereses se comen las ventas", "Paga pocos intereses"],
  turnover: ["Vende poco para los activos que tiene", "Vende mucho para los activos que tiene"],
  revenueGrowth: ["Las ventas vienen cayendo", "Las ventas vienen creciendo"],
  equityGrowth: ["El patrimonio se está reduciendo", "El patrimonio viene creciendo"],
  coverage: ["La ganancia no alcanza bien para los intereses", "Cubre los intereses con holgura"],
  receivableDays: ["Tarda en cobrar lo que vende", "Cobra rápido lo que vende"],
  taxesToAssets: ["Debe muchos impuestos", "Debe pocos impuestos"],
  cashFlowToDebt: [
    "La operación genera poca caja frente a su deuda",
    "La operación genera buena caja",
  ],
  size: ["Su tamaño es más común entre las insolventes", "Su tamaño es menos común entre ellas"],
  inventoryDays: ["Inventario lento", "Inventario ágil o mínimo"],
};

function per(a: number | undefined, b: number | undefined): number | null {
  if (a === undefined || b === undefined || b <= 0) return null;
  const v = a / b;
  return Number.isFinite(v) ? v : null;
}

/** Null when the filing lacks assets or revenue, without which nothing here means much. */
export function features(filing: Filing, before?: Filing): Features | null {
  const v = (n: keyof Filing["lines"]) => filing.lines[n]?.value;
  const assets = v("totalAssets");
  const revenue = v("revenue");
  if (assets === undefined || assets <= 0 || revenue === undefined) return null;
  const prev = consecutive(filing, before) ? before.lines : undefined;
  const costs = v("financeCosts") ?? 0;
  const change = (now: number | undefined, then: number | undefined) =>
    now === undefined || then === undefined ? undefined : now - then;
  const days = (n: number | undefined) => {
    const r = per(n, revenue);
    return r === null ? null : r * 365;
  };
  return {
    debtRatio: per(v("totalLiabilities"), assets),
    currentRatio: per(v("currentAssets"), v("currentLiabilities")),
    cashRatio: per(v("cash"), v("currentLiabilities")),
    retainedToAssets: per(v("retainedEarnings"), assets),
    operatingReturn: per(v("operatingProfit"), assets),
    netReturn: per(v("netIncome"), assets),
    interestBurden: per(costs, revenue),
    turnover: per(revenue, assets),
    revenueGrowth: per(change(revenue, prev?.revenue?.value), prev?.revenue?.value),
    equityGrowth: per(change(v("equity"), prev?.equity?.value), prev?.totalAssets?.value),
    coverage: per(v("operatingProfit"), costs),
    receivableDays: days(v("receivables")),
    taxesToAssets: per(v("taxesDue") ?? 0, assets),
    cashFlowToDebt: per(v("operatingCashFlow"), v("totalLiabilities")),
    size: Math.log10(Math.max(assets, 1)),
    inventoryDays: days(v("inventories")),
  };
}

function points(scale: Scale, x: number | null): number {
  if (x === null) return scale.missing;
  let i = 0;
  while (i < scale.edges.length && x >= (scale.edges[i] ?? Infinity)) i++;
  return scale.points[i] ?? scale.missing;
}

export function score(model: RiskModel, x: Features): number {
  let total = model.intercept;
  for (const [name, scale] of Object.entries(model.features) as [FeatureName, Scale][])
    total += points(scale, x[name]);
  return total;
}

/** Points under this do not move the result enough to mention. */
const NOTICEABLE = 0.15;

export function risk(model: RiskModel, filings: readonly Filing[]): Risk | null {
  const last = filings[0];
  if (!last) return null;
  const x = features(last, filings[1]);
  if (!x) return null;
  const s = score(model, x);
  const group = model.cuts.filter((c) => s > c).length;
  const g = model.groups[group];
  if (!g) return null;
  const drivers = (Object.entries(model.features) as [FeatureName, Scale][])
    // A missing figure says nothing a person could act on.
    .filter(([name]) => x[name] !== null)
    .map(([feature, scale]): Driver => {
      const p = points(scale, x[feature]) - scale.average;
      return { feature, label: LABELS[feature][p > 0 ? 0 : 1], points: Math.round(p * 100) / 100 };
    })
    .sort((a, b) => Math.abs(b.points) - Math.abs(a.points));
  const cases = model.groups.reduce((n, y) => n + y.cases, 0);
  const all = model.groups.reduce((n, y) => n + y.companies, 0);
  const tenth = (n: number) => Math.round(n * 1000) / 10;
  return {
    group,
    groups: model.groups.length,
    per100: tenth(g.rate),
    average100: tenth(cases / all),
    horizonMonths: model.horizonMonths,
    raises: drivers.filter((d) => d.points >= NOTICEABLE).slice(0, 4),
    lowers: drivers.filter((d) => d.points <= -NOTICEABLE).slice(0, 4),
    filing: last.filing,
    year: Number(last.cutoff.slice(0, 4)),
  };
}
