import { fold, type CompanyIndex } from "@duediligente/core";

/**
 * Retrieval evaluation on the real index of ~44,000 companies.
 *
 * Name queries are generated from the index itself, so the right answer is
 * known: the exact name, a lowercased name without "S.A.S.", a name with a
 * typo, a NIT with its check digit, and the first two words only. Sector
 * queries are written by hand in plain words, with the CIIU codes that should
 * come back, and run lexical-only and hybrid to measure what embeddings add.
 */

export type Variant = "exact" | "casual" | "typo" | "nit" | "partial";

export interface NameQuery {
  readonly variant: Variant;
  readonly query: string;
  readonly nit: string;
}

export function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LEGAL = /\b(s\s?a\s?s|s\s?a|ltda|limitada|s\s?c\s?a|y\s?cia|e\s?u|en\s+liquidacion|bic)\b/g;

function typo(word: string, rand: () => number): string {
  const i = 1 + Math.floor(rand() * (word.length - 2));
  const letters = "aeiourstnl";
  const swap = letters[Math.floor(rand() * letters.length)] ?? "a";
  return word.slice(0, i) + (swap === word[i] ? "x" : swap) + word.slice(i + 1);
}

/** Queries generated from `n` random active companies with distinctive names. */
export function nameQueries(index: CompanyIndex, seed: number, n: number): NameQuery[] {
  const rand = mulberry32(seed);
  const pool = index.companies.filter(
    (c) => c.status === "ACTIVA" && fold(c.name).replace(LEGAL, "").trim().split(" ").length >= 2,
  );
  const out: NameQuery[] = [];
  const used = new Set<string>();
  while (out.length < n * 5 && used.size < pool.length) {
    const c = pool[Math.floor(rand() * pool.length)];
    if (!c || used.has(c.nit)) continue;
    used.add(c.nit);
    const casual = fold(c.name).replace(LEGAL, "").replace(/\s+/g, " ").trim();
    const words = casual.split(" ");
    const longest = words.reduce((a, b) => (b.length > a.length ? b : a), "");
    if (longest.length < 6) continue;
    out.push(
      { variant: "exact", query: c.name, nit: c.nit },
      { variant: "casual", query: casual, nit: c.nit },
      { variant: "typo", query: casual.replace(longest, typo(longest, rand)), nit: c.nit },
      { variant: "nit", query: `${c.nit}-${String(Math.floor(rand() * 10))}`, nit: c.nit },
      { variant: "partial", query: words.slice(0, 2).join(" "), nit: c.nit },
    );
  }
  return out;
}

export interface RankScore {
  readonly queries: number;
  readonly recallAt1: number;
  readonly recallAt5: number;
  readonly mrr: number;
}

export function scoreRanks(ranks: readonly (number | null)[]): RankScore {
  const n = ranks.length || 1;
  return {
    queries: ranks.length,
    recallAt1: ranks.filter((r) => r === 1).length / n,
    recallAt5: ranks.filter((r) => r !== null && r <= 5).length / n,
    mrr: ranks.reduce<number>((s, r) => s + (r ? 1 / r : 0), 0) / n,
  };
}

export function evaluateNames(
  index: CompanyIndex,
  queries: readonly NameQuery[],
): Record<Variant, RankScore> {
  const ranks = new Map<Variant, (number | null)[]>();
  for (const q of queries) {
    const hits = index.search(q.query, { limit: 10 }).hits;
    const i = hits.findIndex((h) => h.company.nit === q.nit);
    const list = ranks.get(q.variant) ?? [];
    list.push(i === -1 ? null : i + 1);
    ranks.set(q.variant, list);
  }
  const variants: Variant[] = ["exact", "casual", "typo", "nit", "partial"];
  return Object.fromEntries(variants.map((v) => [v, scoreRanks(ranks.get(v) ?? [])])) as Record<
    Variant,
    RankScore
  >;
}

/** Plain-language sector questions and the CIIU prefixes a good answer contains. */
export const SECTOR_QUERIES: readonly {
  readonly query: string;
  readonly expect: readonly string[];
}[] = [
  { query: "empresas de logística", expect: ["H49", "H52", "H53"] },
  { query: "transportadoras de carga", expect: ["H4923", "H52"] },
  { query: "panaderías", expect: ["C1081"] },
  { query: "colegios privados", expect: ["P85"] },
  { query: "hoteles", expect: ["I551"] },
  { query: "restaurantes", expect: ["I561"] },
  { query: "desarrollo de software", expect: ["J62", "J58"] },
  { query: "clínicas y hospitales", expect: ["Q86"] },
  { query: "constructoras de vivienda", expect: ["F41"] },
  { query: "minas de carbón", expect: ["B05"] },
  { query: "laboratorios farmacéuticos", expect: ["C21"] },
  { query: "fábricas de ropa", expect: ["C14", "C13"] },
  { query: "aerolíneas", expect: ["H51"] },
  { query: "inmobiliarias", expect: ["L68"] },
  { query: "agencias de publicidad", expect: ["M73"] },
  { query: "consultoría empresarial", expect: ["M70", "M69"] },
  { query: "generación de energía", expect: ["D35"] },
  { query: "operadores de telecomunicaciones", expect: ["J61"] },
  { query: "cultivo de flores", expect: ["A012", "A013", "A011"] },
  { query: "concesionarios de carros", expect: ["G451", "G452"] },
  { query: "supermercados", expect: ["G471"] },
  { query: "droguerías", expect: ["G4773", "G4645"] },
  { query: "seguridad privada y vigilancia", expect: ["N80"] },
  { query: "productores de café", expect: ["A0121", "C1061", "C1063", "G4631"] },
  { query: "venta de computadores", expect: ["G474", "G465"] },
];

export interface SectorScore {
  /** Share of the top 5 hits whose CIIU is one the query expects, averaged over queries. */
  readonly precisionAt5: number;
  /** Share of queries whose first hit is in an expected sector. */
  readonly top1: number;
  readonly perQuery: readonly { readonly query: string; readonly precisionAt5: number }[];
}

export function evaluateSectors(
  index: CompanyIndex,
  vectors: ReadonlyMap<string, readonly number[]> | null,
): SectorScore {
  const perQuery = SECTOR_QUERIES.map(({ query, expect }) => {
    const queryVector = vectors?.get(query);
    const hits = index.search(query, { limit: 5, ...(queryVector ? { queryVector } : {}) }).hits;
    const good = hits.filter((h) => expect.some((p) => h.company.ciiu.startsWith(p))).length;
    const first = hits[0];
    return {
      query,
      precisionAt5: good / 5,
      top1: first ? expect.some((p) => first.company.ciiu.startsWith(p)) : false,
    };
  });
  return {
    precisionAt5: perQuery.reduce((s, q) => s + q.precisionAt5, 0) / perQuery.length,
    top1: perQuery.filter((q) => q.top1).length / perQuery.length,
    perQuery: perQuery.map(({ query, precisionAt5 }) => ({ query, precisionAt5 })),
  };
}
