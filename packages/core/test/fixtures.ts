import type { Filing, IndexFile, Row, SectorVectors } from "../src/index.js";

const R = "\uFFFD";

/** Long-format rows like datos.gov.co returns them, accents broken as in the source. */
export function rows(
  cutoff: string,
  values: Record<string, number>,
  extra: Partial<Row> = {},
): Row[] {
  return Object.entries(values).map(([concepto, valor]) => ({
    numero_radicado: `${cutoff.slice(0, 4)}-01-000001`,
    punto_entrada: "10 NIIF Plenas - Individual Grupo 1",
    fecha_corte: `${cutoff}T00:00:00.000`,
    concepto: concepto.replace(/[óé]/g, R),
    periodo: "Periodo Actual",
    valor: String(valor),
    ...extra,
  }));
}

export const HEALTHY = {
  "Total de activos": 1000,
  "Activos corrientes totales": 600,
  "Pasivos corrientes totales": 300,
  "Total pasivos": 400,
  "Patrimonio total": 600,
  "Efectivo y equivalentes al efectivo": 100,
  "Inventarios corrientes": 150,
  "Ingresos de actividades ordinarias": 2000,
  "Ganancia bruta": 800,
  "Ganancia (pérdida) por actividades de operación": 300,
  "Costos financieros": 50,
  "Ganancia (pérdida)": 180,
  "Flujos de efectivo netos procedentes de (utilizados en) actividades de operación": 220,
};

export function filing(cutoff: string, lines: Record<string, number>): Filing {
  const out: Record<string, { value: number; concept: string; filing: string }> = {};
  for (const [k, v] of Object.entries(lines))
    out[k] = { value: v, concept: k, filing: `${cutoff}-F` };
  return { cutoff, filing: `${cutoff}-F`, entryPoint: "NIIF Plenas - Individual", lines: out };
}

export const INDEX: IndexFile = {
  built: "2026-12-23",
  columns: [
    "nit",
    "name",
    "department",
    "city",
    "ciiu",
    "sector",
    "status",
    "lastYear",
    "activity",
  ],
  rows: [
    [
      "900111111",
      "TRANSPORTES DEL NORTE SAS",
      "ANTIOQUIA",
      "MEDELLIN-ANTIOQUIA",
      "H4923",
      "Transporte de carga por carretera",
      "ACTIVA",
      2025,
      "Transporte terrestre de mercancías",
    ],
    [
      "900222222",
      "CARGA RAPIDA LTDA",
      "VALLE",
      "CALI-VALLE",
      "H4923",
      "Transporte de carga por carretera",
      "ACTIVA",
      2024,
      "Mudanzas y carga",
    ],
    [
      "900333333",
      "PANADERIA LA ESPIGA SAS",
      "ANTIOQUIA",
      "MEDELLIN-ANTIOQUIA",
      "C1081",
      `Elaboraci${R}n de productos de panader${R}a`,
      "ACTIVA",
      2025,
      "Pan y pasteles",
    ],
    [
      "900444444",
      "CONSTRUCTORA ANDES SA",
      "BOGOTA D.C.",
      "BOGOTA-D.C.-BOGOTA D.C.",
      "F4111",
      `Construcci${R}n de edificios residenciales`,
      "ACUERDO DE REORGANIZACION",
      2023,
      "Vivienda",
    ],
    [
      "900555555",
      "ANDES LOGISTICA SAS",
      "BOGOTA D.C.",
      "BOGOTA-D.C.-BOGOTA D.C.",
      "H5229",
      "Otras actividades complementarias al transporte",
      "ACTIVA",
      2025,
      "Operador logístico y bodegaje",
    ],
  ],
};

/** Three-dimensional toy vectors: [transport, food, construction]. */
export const SECTORS: SectorVectors = {
  model: "toy",
  dimensions: 3,
  sectors: [
    { ciiu: "H4923", label: "Transporte de carga por carretera", vector: [0.98, 0.1, 0.17] },
    {
      ciiu: "H5229",
      label: "Otras actividades complementarias al transporte",
      vector: [0.95, 0.1, 0.3],
    },
    { ciiu: "C1081", label: "Elaboración de productos de panadería", vector: [0.1, 0.99, 0.1] },
    { ciiu: "F4111", label: "Construcción de edificios residenciales", vector: [0.1, 0.1, 0.99] },
  ],
};
