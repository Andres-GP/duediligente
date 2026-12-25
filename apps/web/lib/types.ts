import { z } from "zod";

/** Shapes shared by the browser and the API routes. */

export const LIMITS = { question: 1000, history: 8, answer: 4000, query: 120 } as const;

export const AskRequest = z.object({
  question: z.string().trim().min(2).max(LIMITS.question),
  history: z
    .array(z.object({ role: z.enum(["user", "model"]), text: z.string().max(LIMITS.answer) }))
    .max(LIMITS.history)
    .default([]),
});

export interface TraceInfo {
  readonly model: string;
  readonly calls: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly latencyMs: number;
  readonly costUsd: number;
}

export interface SearchItem {
  readonly nit: string;
  readonly name: string;
  readonly city: string;
  readonly department: string;
  readonly sector: string;
  readonly section: string;
  readonly status: string;
  readonly lastYear: number;
  readonly why: string;
}

export interface SearchResponse {
  readonly query: string;
  readonly mode: "nit" | "hybrid" | "lexical";
  readonly filters: { readonly department?: string; readonly city?: string };
  readonly items: readonly SearchItem[];
}

export interface AskResponse {
  readonly answer: string;
  readonly steps: readonly { readonly tool: string; readonly args: Record<string, unknown> }[];
  readonly citations: readonly string[];
  readonly grounded: boolean;
  readonly ungrounded: readonly string[];
  readonly companies: readonly { readonly nit: string; readonly name: string }[];
  readonly trace: TraceInfo;
}

/** CIIU sections, the letter in front of every code. */
export const SECTIONS: Record<string, string> = {
  A: "Agro",
  B: "Minería",
  C: "Industria",
  D: "Energía",
  E: "Agua y residuos",
  F: "Construcción",
  G: "Comercio",
  H: "Transporte",
  I: "Hoteles y restaurantes",
  J: "Tecnología y medios",
  K: "Finanzas",
  L: "Inmobiliario",
  M: "Servicios profesionales",
  N: "Servicios de apoyo",
  O: "Administración pública",
  P: "Educación",
  Q: "Salud",
  R: "Arte y entretenimiento",
  S: "Otros servicios",
  T: "Hogares",
  U: "Organizaciones extranjeras",
};
