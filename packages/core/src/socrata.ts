/**
 * Minimal client for datos.gov.co (Socrata SODA). Works without a token; an
 * app token only raises the rate limit. Retries 429 and 5xx with backoff.
 */

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
export type Row = Record<string, string | undefined>;

export interface SocrataOptions {
  readonly appToken?: string;
  readonly fetch?: Fetch;
  readonly retries?: number;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly baseUrl?: string;
}

export class SourceError extends Error {
  override readonly name = "SourceError";
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

const DATASET = /^[a-z0-9]{4}-[a-z0-9]{4}$/;

export class Socrata {
  readonly #fetch: Fetch;
  readonly #token: string | undefined;
  readonly #retries: number;
  readonly #sleep: (ms: number) => Promise<void>;
  readonly #base: string;

  constructor(options: SocrataOptions = {}) {
    this.#fetch = options.fetch ?? ((url, init) => fetch(url, init));
    this.#token = options.appToken;
    this.#retries = options.retries ?? 3;
    this.#sleep = options.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.#base = options.baseUrl ?? "https://www.datos.gov.co/resource";
  }

  /** Run a SoQL query. `params` are $select, $where, $order, $group, $limit, $offset. */
  async query(dataset: string, params: Record<string, string | number>): Promise<Row[]> {
    if (!DATASET.test(dataset)) throw new SourceError(`invalid dataset id: ${dataset}`);
    const qs = new URLSearchParams(
      Object.entries(params).map(([k, v]): [string, string] => [k, String(v)]),
    );
    const url = `${this.#base}/${dataset}.json?${qs.toString()}`;
    const headers: Record<string, string> = { accept: "application/json" };
    if (this.#token) headers["X-App-Token"] = this.#token;
    for (let attempt = 0; ; attempt++) {
      let res: Response;
      try {
        res = await this.#fetch(url, { headers });
      } catch (error) {
        if (attempt >= this.#retries) throw new SourceError(`network error: ${String(error)}`);
        await this.#sleep(500 * 2 ** attempt);
        continue;
      }
      if (res.ok) return (await res.json()) as Row[];
      if ((res.status === 429 || res.status >= 500) && attempt < this.#retries) {
        await this.#sleep(500 * 2 ** attempt);
        continue;
      }
      throw new SourceError(`datos.gov.co answered ${String(res.status)}`, res.status);
    }
  }
}

/** SoQL string literal, with quotes escaped. */
export function literal(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}
