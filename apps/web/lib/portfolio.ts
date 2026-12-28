import type { Level, Proceeding } from "@duediligente/core";

/** One row of a checked client list, and what changed since the last time. */

export const MAX_COMPANIES = 50;

export interface PortfolioRow {
  readonly nit: string;
  readonly name: string | null;
  readonly level: Level | null;
  readonly insolvency: { readonly kind: Proceeding; readonly current: boolean } | null;
  readonly group: number | null;
  readonly groups: number;
  readonly per100: number | null;

  readonly year: number | null;
  /** Worst signals first, in words. */
  readonly notes: readonly string[];
}

export interface PortfolioResponse {
  readonly rows: readonly PortfolioRow[];
  readonly asOf: string;
}

/** Bigger is worse. Insolvency first, then the risk group, then the signals. */
export function severity(r: PortfolioRow): number {
  if (r.insolvency?.current)
    return { liquidation: 300, reorganization: 200, agreement: 100 }[r.insolvency.kind];
  const level = r.level === "alert" ? 2 : r.level === "watch" ? 1 : 0;
  return (r.group ?? 0) * 10 + level;
}

export type Seen = Record<string, { severity: number; insolvent: boolean }>;

export function remember(rows: readonly PortfolioRow[]): Seen {
  return Object.fromEntries(
    rows.map((r) => [r.nit, { severity: severity(r), insolvent: r.insolvency?.current ?? false }]),
  );
}

export function change(r: PortfolioRow, before: Seen): "insolvent" | "worse" | "better" | null {
  const old = before[r.nit];
  if (!old) return null;
  if (r.insolvency?.current && !old.insolvent) return "insolvent";
  const now = severity(r);
  // One group up or down. A single signal is not news.
  return now - old.severity >= 10 ? "worse" : old.severity - now >= 10 ? "better" : null;
}

const quote = (v: string | number | null) => {
  const s = v === null ? "" : String(v);
  // A leading = + - @ would run as a formula when the file opens in Excel.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[";\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** Semicolons and a BOM: what Excel in Spanish opens without asking. */
export function toCsv(rows: readonly PortfolioRow[], status: (r: PortfolioRow) => string): string {
  const head = ["NIT", "Empresa", "Estado", "Insolvencias por cada 100 parecidas", "Año"];
  const body = rows.map((r) =>
    [r.nit, r.name, status(r), r.per100 === null ? null : r.per100.toLocaleString("es-CO"), r.year]
      .map(quote)
      .join(";"),
  );
  return `\uFEFF${[head.join(";"), ...body].join("\r\n")}`;
}
