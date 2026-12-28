import {
  risk,
  type CompanyIndex,
  type Filing,
  type InsolvencyCase,
  type InsolvencyIndex,
  type Profile,
  type Risk,
  type RiskModel,
  type SearchOptions,
  type SearchResult,
  type Supersociedades,
} from "@duediligente/core";
import type { DataSource } from "./agent.js";
import type { Embedder } from "./embed.js";

/** Tiny LRU so repeated questions about the same company don't hit datos.gov.co again. */
class Lru<V> {
  readonly #map = new Map<string, { at: number; value: Promise<V> }>();
  constructor(
    readonly size: number,
    readonly ttlMs: number,
    readonly now: () => number = Date.now,
  ) {}

  get(key: string, load: () => Promise<V>): Promise<V> {
    const hit = this.#map.get(key);
    if (hit && this.now() - hit.at < this.ttlMs) {
      this.#map.delete(key);
      this.#map.set(key, hit);
      return hit.value;
    }
    const value = load();
    // Failed loads are not cached.
    value.catch(() => this.#map.delete(key));
    this.#map.set(key, { at: this.now(), value });
    if (this.#map.size > this.size) {
      const oldest = this.#map.keys().next().value;
      if (oldest !== undefined) this.#map.delete(oldest);
    }
    return value;
  }
}

/**
 * The agent's data: the local company index for search (embedding the query
 * when an embedder is configured), and live filings from datos.gov.co.
 */
export class LiveData implements DataSource {
  readonly #filings: Lru<Filing[]>;
  readonly #profiles: Lru<Profile | null>;

  constructor(
    readonly index: CompanyIndex,
    readonly source: Supersociedades,
    readonly embedder: Embedder | null = null,
    readonly options: {
      cacheSize?: number;
      ttlMs?: number;
      now?: () => number;
      riskModel?: RiskModel | null;
      insolvencies?: InsolvencyIndex | null;
    } = {},
  ) {
    const size = options.cacheSize ?? 200;
    const ttl = options.ttlMs ?? 6 * 60 * 60 * 1000;
    this.#filings = new Lru(size, ttl, options.now);
    this.#profiles = new Lru(size, ttl, options.now);
  }

  async search(query: string, options: SearchOptions = {}): Promise<SearchResult> {
    if (!this.embedder || !this.index.semantic || /\d{6,}/.test(query))
      return this.index.search(query, options);
    try {
      const [queryVector] = await this.embedder.embed([query], "RETRIEVAL_QUERY");
      return this.index.search(query, { ...options, ...(queryVector ? { queryVector } : {}) });
    } catch {
      // Embeddings are an enhancement: fall back to lexical search.
      return this.index.search(query, options);
    }
  }

  /** Null without a model: its weights are not part of the repository. */
  risk(filings: readonly Filing[]): Risk | null {
    return this.options.riskModel ? risk(this.options.riskModel, filings) : null;
  }

  insolvency(nit: string): InsolvencyCase | null {
    return this.options.insolvencies?.byNit(nit) ?? null;
  }

  filings(nit: string): Promise<Filing[]> {
    return this.#filings.get(nit, () => this.source.filings(nit));
  }

  profile(nit: string): Promise<Profile | null> {
    return this.#profiles.get(nit, () => this.source.profile(nit));
  }
}
