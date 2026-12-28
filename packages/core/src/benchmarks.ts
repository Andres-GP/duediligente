import type { RatioName } from "./ratios.js";

/** What is normal in each CIIU division, from every company that filed that year. */

export type BenchmarkName =
  | Extract<
      RatioName,
      "currentRatio" | "debtRatio" | "netMargin" | "roa" | "receivableDays" | "payableDays"
    >
  | "revenueGrowth";

export interface SectorStats {
  readonly n: number;
  /** Active companies in the division, the base of `insolvent24m`. */
  readonly active: number;
  readonly insolvent24m: number;
  /** Share in the riskiest tenth of the model. */
  readonly highRisk: number;
  /** 25th percentile, median and 75th percentile. */
  readonly q: Record<BenchmarkName, readonly [number, number, number]>;
}

export interface BenchmarkFile {
  readonly year: number;
  readonly sectors: Record<string, SectorStats>;
}

export type Place = "low" | "middle" | "high";

/** "G4661 - Comercio…" and "G4661" are both division "G46". */
export function division(ciiu: string | null | undefined): string | null {
  return /^([A-U]\d\d)/.exec(ciiu ?? "")?.[1] ?? null;
}

/** Where a value falls: the lowest quarter, the middle half or the highest quarter of the sector. */
export function place(stats: SectorStats, name: BenchmarkName, value: number): Place {
  const [low, , high] = stats.q[name];
  return value < low ? "low" : value > high ? "high" : "middle";
}

/** Insolvencies per 1,000 active companies in the last 24 months. */
export function insolvencyRate(s: SectorStats): number {
  return s.active === 0 ? 0 : Math.round((s.insolvent24m / s.active) * 10_000) / 10;
}
