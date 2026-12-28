/**
 * The source ships accented letters as U+FFFD ("Raz\uFFFDn social"). Matching on
 * the ASCII letters only makes both spellings equal.
 */
export function conceptKey(text: string): string {
  // Drop accented letters outright, so "Razón" and "Raz\uFFFDn" both become "razn".
  return text
    .normalize("NFC")
    .replace(/[^\x20-\x7e]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Financial lines the ratios need, keyed by the label in the IFRS taxonomy. */
export const LINES = {
  totalAssets: { statement: "balance", label: "Total de activos" },
  currentAssets: { statement: "balance", label: "Activos corrientes totales" },
  currentLiabilities: { statement: "balance", label: "Pasivos corrientes totales" },
  totalLiabilities: { statement: "balance", label: "Total pasivos" },
  equity: { statement: "balance", label: "Patrimonio total" },
  cash: { statement: "balance", label: "Efectivo y equivalentes al efectivo" },
  inventories: { statement: "balance", label: "Inventarios corrientes" },
  receivables: {
    statement: "balance",
    label: "Cuentas comerciales por cobrar y otras cuentas por cobrar corrientes",
  },
  payables: {
    statement: "balance",
    label: "Cuentas por pagar comerciales y otras cuentas por pagar corrientes",
  },
  taxesDue: { statement: "balance", label: "Pasivos por impuestos corrientes, corriente" },
  retainedEarnings: { statement: "balance", label: "Ganancias acumuladas" },
  revenue: { statement: "income", label: "Ingresos de actividades ordinarias" },
  costOfSales: { statement: "income", label: "Costo de ventas" },
  grossProfit: { statement: "income", label: "Ganancia bruta" },
  operatingProfit: {
    statement: "income",
    label: "Ganancia (pérdida) por actividades de operación",
  },
  financeCosts: { statement: "income", label: "Costos financieros" },
  netIncome: { statement: "income", label: "Ganancia (pérdida)" },
  operatingCashFlow: {
    statement: "cashflow",
    label: "Flujos de efectivo netos procedentes de (utilizados en) actividades de operación",
  },
} as const;

export type LineName = keyof typeof LINES;

export const DATASETS = {
  balance: "pfdp-zks5",
  income: "prwj-nzxa",
  cashflow: "ctcp-462n",
  cover: "6hqw-m3dm",
} as const;

const BY_KEY = new Map<string, LineName>(
  (Object.entries(LINES) as [LineName, { label: string }][]).map(([name, l]) => [
    conceptKey(l.label),
    name,
  ]),
);

// The label before 2021.
BY_KEY.set(conceptKey("Cuentas por pagar comerciales y otras cuentas por pagar"), "payables");

export function lineFor(concept: string): LineName | undefined {
  return BY_KEY.get(conceptKey(concept));
}
