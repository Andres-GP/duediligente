import { DATASETS, LINES, lineFor, conceptKey, type LineName } from "./concepts.js";
import { literal, type Row, type Socrata } from "./socrata.js";
import { repair } from "./text.js";

/**
 * Financial statements of one company, one entry per year-end filing, with
 * every value traceable to its filing (numero_radicado) and concept.
 */

export interface Value {
  readonly value: number;
  readonly concept: string;
  readonly filing: string;
}

export interface Filing {
  /** Year-end date, YYYY-MM-DD. */
  readonly cutoff: string;
  readonly filing: string;
  /** e.g. "NIIF Plenas - Individual Grupo 1". */
  readonly entryPoint: string;
  readonly lines: Partial<Record<LineName, Value>>;
}

export interface Profile {
  readonly nit: string;
  readonly name: string | null;
  readonly status: string | null;
  readonly ciiu: string | null;
  readonly department: string | null;
  readonly city: string | null;
  readonly legalForm: string | null;
  readonly activity: string | null;
  readonly auditorOpinion: string | null;
  readonly lastCutoff: string | null;
}

const PROFILE: Record<Exclude<keyof Profile, "nit" | "lastCutoff">, string> = {
  name: "Razón social de la sociedad",
  status: "Estado actual",
  ciiu: "Clasificación Industrial Internacional Uniforme Versión 4 A.C (CIIU)",
  department: "Departamento de la dirección del domicilio",
  city: "Ciudad de la dirección del domicilio",
  legalForm: "Tipo societario",
  activity: "Objeto social principal",
  auditorOpinion: "Concepto del Revisor fiscal en su informe",
};
const PROFILE_KEYS = new Map(
  Object.entries(PROFILE).map(([field, label]) => [conceptKey(label), field]),
);
// Older taxonomies label CIIU without the "(CIIU)" suffix.
PROFILE_KEYS.set(
  conceptKey("Clasificación Industrial Internacional Uniforme Versión 4 A.C"),
  "ciiu",
);

/** Individual and separate statements describe the legal entity; prefer them over consolidated. */
function entryRank(entryPoint: string): number {
  const e = entryPoint.toLowerCase();
  if (e.includes("individual")) return 0;
  if (e.includes("separado")) return 1;
  if (e.includes("consolidado")) return 2;
  return 3;
}

function day(ts: string | undefined): string {
  return (ts ?? "").slice(0, 10);
}

/** "Periodo Actual", or an old-style "2019-dic-31" equal to the cutoff, is the current period. */
export function isCurrent(periodo: string | undefined, cutoff: string): boolean {
  if (!periodo) return false;
  if (periodo === "Periodo Actual") return true;
  if (periodo === "Periodo Anterior") return false;
  const m = /^(\d{4})-([a-z]{3})-(\d{2})$/i.exec(periodo);
  if (!m) return false;
  const months = [
    "ene",
    "feb",
    "mar",
    "abr",
    "may",
    "jun",
    "jul",
    "ago",
    "sep",
    "oct",
    "nov",
    "dic",
  ];
  const mm = months.indexOf((m[2] ?? "").toLowerCase()) + 1;
  return `${m[1] ?? ""}-${String(mm).padStart(2, "0")}-${m[3] ?? ""}` === cutoff;
}

export function number(text: string | undefined): number | null {
  if (text === undefined || text.trim() === "") return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

interface Draft {
  entry: string;
  filing: string;
  lines: Partial<Record<LineName, Value>>;
}

/**
 * Group long-format rows into one filing per year-end, keeping the best entry point. A company
 * can file the same year twice (a correction): filings are never mixed, and the newest wins.
 */
export function toFilings(rows: readonly Row[]): Filing[] {
  const byCutoff = new Map<string, Map<string, Draft>>();
  for (const r of rows) {
    const cutoff = day(r.fecha_corte);
    // Year-end filings only; interim cuts would mix periods.
    if (!cutoff.endsWith("-12-31")) continue;
    if (!isCurrent(r.periodo, cutoff)) continue;
    const line = lineFor(r.concepto ?? "");
    const value = number(r.valor);
    if (!line || value === null) continue;
    const entry = r.punto_entrada ?? "";
    const filing = r.numero_radicado ?? "";
    const id = `${entry}|${filing}`;
    const perEntry = byCutoff.get(cutoff) ?? new Map<string, Draft>();
    const f: Draft = perEntry.get(id) ?? { entry, filing, lines: {} };
    f.lines[line] ??= { value, concept: LINES[line].label, filing };
    perEntry.set(id, f);
    byCutoff.set(cutoff, perEntry);
  }
  const out: Filing[] = [];
  for (const [cutoff, perEntry] of byCutoff) {
    const best = [...perEntry.values()].sort(
      (a, b) =>
        entryRank(a.entry) - entryRank(b.entry) ||
        Object.keys(b.lines).length - Object.keys(a.lines).length ||
        b.filing.localeCompare(a.filing),
    )[0];
    if (!best) continue;
    out.push({
      cutoff,
      filing: best.filing,
      entryPoint: best.entry.replace(/^\d+\s*/, ""),
      lines: best.lines,
    });
  }
  return out.sort((a, b) => b.cutoff.localeCompare(a.cutoff));
}

export function toProfile(nit: string, rows: readonly Row[]): Profile | null {
  if (rows.length === 0) return null;
  const last =
    rows
      .map((r) => day(r.fecha_corte))
      .sort()
      .at(-1) ?? null;
  const found: Record<string, string> = {};
  for (const r of rows) {
    if (day(r.fecha_corte) !== last) continue;
    const field = PROFILE_KEYS.get(conceptKey(r.concepto ?? ""));
    const v = r.valor?.trim();
    if (field && v && !found[field]) found[field] = repair(v);
  }
  const get = (k: string) => found[k] ?? null;
  return {
    nit,
    name: get("name"),
    status: get("status"),
    ciiu: get("ciiu"),
    department: get("department"),
    city: get("city"),
    legalForm: get("legalForm"),
    activity: get("activity"),
    auditorOpinion: get("auditorOpinion"),
    lastCutoff: last,
  };
}

/** The source replaces accented letters with U+FFFD, but not in every year. */
function spellings(label: string): string[] {
  return [...new Set([label, label.replace(/[^\x20-\x7e]/g, "\uFFFD")])];
}

const NIT = /^\d{6,12}$/;

export class Supersociedades {
  constructor(readonly socrata: Socrata) {}

  /** Year-end filings from `sinceYear` on, newest first. */
  async filings(nit: string, sinceYear = new Date().getFullYear() - 6): Promise<Filing[]> {
    if (!NIT.test(nit)) throw new Error(`invalid NIT: ${nit}`);
    const where = `nit = ${literal(nit)} AND fecha_corte >= ${literal(`${String(sinceYear)}-01-01T00:00:00.000`)}`;
    const params = {
      $select: "numero_radicado, punto_entrada, fecha_corte, concepto, periodo, valor",
      $where: where,
      $limit: 20_000,
    };
    const parts = await Promise.all(
      (["balance", "income", "cashflow"] as const).map((s) =>
        this.socrata.query(DATASETS[s], params),
      ),
    );
    return toFilings(parts.flat());
  }

  /** Filings of many companies in one round of queries, for checking a whole client list. */
  async filingsOf(
    nits: readonly string[],
    sinceYear = new Date().getFullYear() - 3,
  ): Promise<Map<string, Filing[]>> {
    const bad = nits.find((n) => !NIT.test(n));
    if (bad !== undefined) throw new Error(`invalid NIT: ${bad}`);
    const out = new Map<string, Row[]>(nits.map((n) => [n, []]));
    if (nits.length === 0) return new Map();
    // Only the lines we use: a full set of statements for 50 companies is over 100,000 rows.
    const wanted = (s: string) =>
      Object.values(LINES)
        .filter((l) => l.statement === s)
        .flatMap((l) => spellings(l.label))
        .map(literal)
        .join(",");
    const parts = await Promise.all(
      (["balance", "income", "cashflow"] as const).map((s) =>
        this.socrata.query(DATASETS[s], {
          $select: "nit, numero_radicado, punto_entrada, fecha_corte, concepto, periodo, valor",
          $where: `nit in (${nits.map(literal).join(",")}) AND fecha_corte >= ${literal(`${String(sinceYear)}-01-01T00:00:00.000`)} AND concepto in (${wanted(s)})`,
          $limit: 50_000,
        }),
      ),
    );
    for (const r of parts.flat()) out.get(r.nit ?? "")?.push(r);
    return new Map([...out].map(([n, rows]) => [n, toFilings(rows)]));
  }

  async profile(nit: string): Promise<Profile | null> {
    if (!NIT.test(nit)) throw new Error(`invalid NIT: ${nit}`);
    const rows = await this.socrata.query(DATASETS.cover, {
      $select: "fecha_corte, concepto, valor",
      $where: `nit = ${literal(nit)}`,
      $order: "fecha_corte DESC",
      $limit: 400,
    });
    return toProfile(nit, rows);
  }
}
