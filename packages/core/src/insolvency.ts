/**
 * Insolvency proceedings before Supersociedades (Ley 1116 de 2006), from the list it publishes
 * every month. Cases leave the list when they end, so the file keeps every list since 2019.
 */

export type Proceeding = "liquidation" | "reorganization" | "agreement";

export interface InsolvencyCase {
  readonly kind: Proceeding;
  /** When it opened: YYYY-MM, or just YYYY when the list does not say. */
  readonly opened: string | null;
  /** Last monthly list the company appears in, YYYY-MM. */
  readonly seen: string;
  /** Still in the newest list. */
  readonly current: boolean;
}

export interface InsolvencyFile {
  readonly source: string;
  /** Newest list included, YYYY-MM. */
  readonly asOf: string;
  readonly rows: readonly (readonly [nit: string, kind: string, opened: string, seen: string])[];
}

const KIND: Record<string, Proceeding> = {
  L: "liquidation",
  R: "reorganization",
  A: "agreement",
};

export const PROCEEDINGS: Record<Proceeding, { title: string; detail: string }> = {
  liquidation: {
    title: "En liquidación judicial",
    detail:
      "Un juez está vendiendo sus bienes para pagar las deudas. Si te debe, tienes que hacerte parte del proceso.",
  },
  reorganization: {
    title: "En reorganización empresarial",
    detail:
      "Está negociando con sus acreedores bajo la Ley 1116. Las deudas anteriores al proceso quedan congeladas hasta el acuerdo.",
  },
  agreement: {
    title: "Cumpliendo un acuerdo de reorganización",
    detail:
      "Ya acordó con sus acreedores cómo pagar lo que debía. Si incumple, puede terminar en liquidación.",
  },
};

export class InsolvencyIndex {
  readonly asOf: string;
  readonly #cases = new Map<string, InsolvencyCase>();

  constructor(file: InsolvencyFile) {
    this.asOf = file.asOf;
    for (const [nit, k, opened, seen] of file.rows) {
      const kind = KIND[k];
      if (!kind) continue;
      this.#cases.set(nit, { kind, opened: opened || null, seen, current: seen === file.asOf });
    }
  }

  get size(): number {
    return this.#cases.size;
  }

  byNit(nit: string): InsolvencyCase | null {
    return this.#cases.get(nit) ?? null;
  }
}
