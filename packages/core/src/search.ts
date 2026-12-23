import { fold, repair } from "./text.js";

/**
 * Hybrid company search over ~44,000 Supersociedades filers.
 *
 * - Exact: a NIT in the query wins outright.
 * - Lexical: BM25 over name, sector and business description, tolerant to
 *   typos (edit distance 1) and to an unfinished last word.
 * - Semantic: the query embedding is compared with one embedding per CIIU
 *   sector, so "logística" finds "transporte de carga por carretera".
 * - Places named in the query become filters, not search words.
 * Rankings are fused with Reciprocal Rank Fusion, and every hit says why it matched.
 */

export interface Company {
  readonly nit: string;
  readonly name: string;
  readonly department: string;
  readonly city: string;
  readonly ciiu: string;
  readonly sector: string;
  readonly status: string;
  readonly lastYear: number;
  readonly activity: string;
}

export interface IndexFile {
  readonly built: string;
  readonly columns: readonly string[];
  readonly rows: readonly (readonly (string | number)[])[];
}

export interface SectorVectors {
  readonly model: string;
  readonly dimensions: number;
  readonly sectors: readonly {
    readonly ciiu: string;
    readonly label: string;
    readonly vector: readonly number[];
  }[];
}

export interface Hit {
  readonly company: Company;
  readonly score: number;
  readonly why: {
    readonly nit?: true;
    readonly name?: "exact" | "prefix";
    readonly terms?: readonly string[];
    readonly sector?: { readonly label: string; readonly similarity: number };
  };
}

export interface SearchOptions {
  readonly limit?: number;
  /** Query embedding, same model as the sector vectors. Without it, search is lexical only. */
  readonly queryVector?: readonly number[];
  readonly department?: string;
  readonly ciiu?: string;
}

export interface SearchResult {
  readonly hits: readonly Hit[];
  /** Places detected in the query and applied as filters. */
  readonly filters: { readonly department?: string; readonly city?: string };
  readonly mode: "nit" | "hybrid" | "lexical";
}

const STOP = new Set(
  "de del la el los las y e en a o para por con sus su al que empresa empresas compania companias sociedad sociedades sas s a ltda sa cia limitada y ca colombia cual cuales muy esta son hay".split(
    " ",
  ),
);
const FIELD_WEIGHT = { name: 3, sector: 1.5, activity: 1 } as const;
const K1 = 1.2;
const B = 0.75;
const RRF_K = 60;

function tokens(text: string): string[] {
  return fold(text)
    .split(" ")
    .filter((t) => t.length > 1 && !STOP.has(t));
}

function editDistanceAtMostOne(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++edits > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

const LEGAL =
  /\b(sociedad por acciones simplificadas?|sociedad anonima|s a s|sas|s a|sa|ltda|limitada|s c a|sca|y cia|e u|eu|bic|en liquidacion|en reorganizacion)\b/g;

/** Comparable company name: folded, without legal form. */
export function nameKey(text: string): string {
  return fold(text).replace(LEGAL, " ").replace(/\s+/g, " ").trim();
}

/** "SAN-VICENTE-DEL-CAGUAN-CAQUETA" with department CAQUETA is the city "san vicente del caguan". */
export function cityName(city: string, department: string): string {
  const c = fold(city.replace(/-/g, " "));
  const d = fold(department);
  const stripped = d && c.endsWith(` ${d}`) ? c.slice(0, -d.length - 1) : c;
  return stripped.replace(/\s+d c$/, "").trim();
}

export class CompanyIndex {
  readonly companies: readonly Company[];
  readonly built: string;
  readonly #byNit = new Map<string, number>();
  readonly #postings = new Map<string, Map<number, number>>();
  readonly #idf = new Map<string, number>();
  readonly #byCiiu = new Map<string, number[]>();
  readonly #byKey = new Map<string, number[]>();
  readonly #keys: string[] = [];
  readonly #departments = new Map<string, string>();
  readonly #cities = new Map<string, string>();
  #sectors: SectorVectors | null = null;

  constructor(file: IndexFile) {
    this.built = file.built;
    const col = (name: string) => file.columns.indexOf(name);
    const c = {
      nit: col("nit"),
      name: col("name"),
      department: col("department"),
      city: col("city"),
      ciiu: col("ciiu"),
      sector: col("sector"),
      status: col("status"),
      lastYear: col("lastYear"),
      activity: col("activity"),
    };
    const s = (row: readonly (string | number)[], i: number) => String(row[i] ?? "");
    this.companies = file.rows.map((row) => ({
      nit: s(row, c.nit),
      name: repair(s(row, c.name)),
      department: repair(s(row, c.department)),
      city: repair(s(row, c.city)),
      ciiu: s(row, c.ciiu),
      sector: repair(s(row, c.sector)),
      status: repair(s(row, c.status)),
      lastYear: Number(row[c.lastYear] ?? 0),
      activity: repair(s(row, c.activity)),
    }));

    const lengths: number[] = [];
    this.companies.forEach((co, id) => {
      this.#byNit.set(co.nit, id);
      const list = this.#byCiiu.get(co.ciiu) ?? [];
      list.push(id);
      this.#byCiiu.set(co.ciiu, list);
      const key = nameKey(co.name);
      this.#keys.push(key);
      const same = this.#byKey.get(key) ?? [];
      same.push(id);
      this.#byKey.set(key, same);
      if (co.department) this.#departments.set(fold(co.department), co.department);
      const city = cityName(co.city, co.department);
      // Short or common words ("la", "san") make poor place names.
      if (city.length >= 4 && !STOP.has(city)) this.#cities.set(city, city.toUpperCase());
      let length = 0;
      for (const [field, weight] of Object.entries(FIELD_WEIGHT) as [
        keyof typeof FIELD_WEIGHT,
        number,
      ][]) {
        for (const t of tokens(co[field])) {
          const p = this.#postings.get(t) ?? new Map<number, number>();
          p.set(id, (p.get(id) ?? 0) + weight);
          this.#postings.set(t, p);
          length += weight;
        }
      }
      lengths.push(length);
    });
    this.#avg = lengths.reduce((a, b) => a + b, 0) / Math.max(1, lengths.length);
    this.#lengths = lengths;
    const n = this.companies.length;
    for (const [t, p] of this.#postings)
      this.#idf.set(t, Math.log(1 + (n - p.size + 0.5) / (p.size + 0.5)));
  }

  readonly #avg: number;
  readonly #lengths: number[];

  /** Attach sector embeddings to enable the semantic half of the search. */
  withSectors(vectors: SectorVectors): this {
    this.#sectors = vectors;
    return this;
  }

  get semantic(): boolean {
    return this.#sectors !== null;
  }

  get sectorModel(): string | null {
    return this.#sectors?.model ?? null;
  }

  byNit(nit: string): Company | undefined {
    const id = this.#byNit.get(nit.replace(/\D/g, ""));
    return id === undefined ? undefined : this.companies[id];
  }

  /** Expand a query word to indexed terms: exact, typo-tolerant, or as a prefix. */
  #expand(term: string, isLast: boolean): [string, number][] {
    if (this.#postings.has(term)) return [[term, 1]];
    const out: [string, number][] = [];
    for (const candidate of this.#postings.keys()) {
      if (term.length >= 4 && candidate[0] === term[0] && editDistanceAtMostOne(term, candidate))
        out.push([candidate, 0.7]);
      else if (isLast && term.length >= 3 && candidate.startsWith(term)) out.push([candidate, 0.6]);
      if (out.length >= 12) break;
    }
    return out;
  }

  #filters(words: string[]): { department?: string; city?: string; rest: string[] } {
    const rest: string[] = [];
    let department: string | undefined;
    let city: string | undefined;
    for (let i = 0; i < words.length; i++) {
      const w = words[i] ?? "";
      const pair = i + 1 < words.length ? `${w} ${words[i + 1] ?? ""}` : "";
      if (pair && this.#cities.has(pair)) {
        city = this.#cities.get(pair);
        i++;
      } else if (pair && this.#departments.has(pair)) {
        department = this.#departments.get(pair);
        i++;
      } else if (this.#departments.has(w)) department = this.#departments.get(w);
      else if (w !== "valle" && this.#cities.has(w)) city = this.#cities.get(w);
      else rest.push(w);
    }
    // "Bogotá" is both a city and a department; treat it as the department.
    if (city && fold(city) === "bogota") {
      department = this.#departments.get("bogota d c") ?? department;
      city = undefined;
    }
    return { ...(department ? { department } : {}), ...(city ? { city } : {}), rest };
  }

  search(query: string, options: SearchOptions = {}): SearchResult {
    const limit = options.limit ?? 10;
    const digits = query.replace(/[.\s]/g, "").match(/\d{6,12}/)?.[0];
    if (digits) {
      const hit = this.byNit(digits) ?? this.byNit(digits.slice(0, -1));
      if (hit)
        return { hits: [{ company: hit, score: 1, why: { nit: true } }], filters: {}, mode: "nit" };
    }

    const words = fold(query).split(" ").filter(Boolean);
    const key = nameKey(query);
    const exact = new Set(this.#byKey.get(key) ?? []);
    // A name that contains a place ("Inmobiliaria Bogotá") is a name, not a filter.
    const { rest, ...found } = exact.size > 0 ? { rest: words } : this.#filters(words);
    const department = options.department ?? found.department;
    const city = found.city;
    const allowed = (co: Company) =>
      (!department || fold(co.department) === fold(department)) &&
      (!city || cityName(co.city, co.department) === fold(city)) &&
      (!options.ciiu || co.ciiu.startsWith(options.ciiu));

    // Lexical (BM25).
    const terms = rest.filter((t) => t.length > 1 && !STOP.has(t));
    const lexical = new Map<number, { score: number; terms: Set<string> }>();
    terms.forEach((term, i) => {
      for (const [t, weight] of this.#expand(term, i === terms.length - 1)) {
        const idf = this.#idf.get(t) ?? 0;
        for (const [id, tf] of this.#postings.get(t) ?? []) {
          const len = this.#lengths[id] ?? this.#avg;
          const s = (idf * tf * (K1 + 1)) / (tf + K1 * (1 - B + (B * len) / this.#avg));
          const e = lexical.get(id) ?? { score: 0, terms: new Set<string>() };
          e.score += s * weight;
          e.terms.add(t);
          lexical.set(id, e);
        }
      }
    });
    const lexRank = [...lexical.entries()]
      .filter(([id]) => allowed(this.companies[id] as Company))
      // Reward matching every query word, then BM25.
      .sort((a, b) => b[1].terms.size - a[1].terms.size || b[1].score - a[1].score)
      .slice(0, 200);

    // Semantic (sector embeddings).
    const semRank: [number, { label: string; similarity: number }][] = [];
    if (this.#sectors && options.queryVector) {
      const q = options.queryVector;
      const scored = this.#sectors.sectors
        .map((s) => ({ s, sim: s.vector.reduce((acc, v, i) => acc + v * (q[i] ?? 0), 0) }))
        .sort((a, b) => b.sim - a.sim);
      const best = scored[0]?.sim ?? 0;
      for (const { s, sim } of scored.slice(0, 5)) {
        if (sim < 0.5 || sim < best - 0.08) break;
        const ids = (this.#byCiiu.get(s.ciiu) ?? [])
          .filter((id) => allowed(this.companies[id] as Company))
          .sort(
            (a, b) =>
              (lexical.get(b)?.score ?? 0) - (lexical.get(a)?.score ?? 0) ||
              (this.companies[b]?.lastYear ?? 0) - (this.companies[a]?.lastYear ?? 0),
          );
        for (const id of ids.slice(0, 100))
          semRank.push([id, { label: s.label, similarity: Math.round(sim * 100) / 100 }]);
      }
    }

    // Reciprocal Rank Fusion.
    const fused = new Map<number, { score: number; why: Hit["why"] }>();
    lexRank.forEach(([id, e], rank) => {
      fused.set(id, { score: 1 / (RRF_K + rank), why: { terms: [...e.terms] } });
    });
    semRank.forEach(([id, sector], rank) => {
      const prev = fused.get(id);
      fused.set(id, {
        score: (prev?.score ?? 0) + 1 / (RRF_K + rank),
        why: { ...(prev?.why ?? {}), sector },
      });
    });
    // A place with no other words: list the most recent filers there.
    if (fused.size === 0 && terms.length === 0 && (department || city || options.ciiu)) {
      this.companies.forEach((co, id) => {
        if (allowed(co)) fused.set(id, { score: co.lastYear / 1e6, why: {} });
      });
    }

    // Name matches go first: the exact name, then names that start with the query.
    for (const id of exact) {
      const prev = fused.get(id);
      fused.set(id, {
        score: (prev?.score ?? 0) + 1,
        why: { ...(prev?.why ?? {}), name: "exact" },
      });
    }
    if (key.length >= 4) {
      let found = 0;
      this.#keys.forEach((k, id) => {
        if (found >= 50 || exact.has(id) || !k.startsWith(`${key} `)) return;
        if (!allowed(this.companies[id] as Company)) return;
        found++;
        const prev = fused.get(id);
        fused.set(id, {
          score: (prev?.score ?? 0) + 0.5,
          why: { ...(prev?.why ?? {}), name: "prefix" },
        });
      });
    }

    const hits = [...fused.entries()]
      .sort((a, b) => b[1].score - a[1].score)
      .slice(0, limit)
      .map(([id, e]) => ({
        company: this.companies[id] as Company,
        score: Math.round(e.score * 1e4) / 1e4,
        why: e.why,
      }));
    return {
      hits,
      filters: { ...(department ? { department } : {}), ...(city ? { city } : {}) },
      mode: semRank.length > 0 ? "hybrid" : "lexical",
    };
  }
}
