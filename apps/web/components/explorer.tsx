"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SECTIONS, type SearchResponse } from "@/lib/types";

const Galaxy = dynamic(() => import("./galaxy").then((m) => m.Galaxy), { ssr: false });

const EXAMPLES = ["Bavaria", "logística en Antioquia", "860005224", "clínicas en Cali", "software"];

/** Search box over the galaxy: results on the left, sectors lighting up behind. */
export function Explorer({ counts, total }: { counts: Record<string, number>; total: number }) {
  const [q, setQ] = useState("");
  const [result, setResult] = useState<SearchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    clearTimeout(timer.current);
    const query = q.trim();
    if (query.length < 2) {
      setResult(null);
      return;
    }
    timer.current = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(query)}`)
        .then(async (res) => {
          const body = (await res.json()) as SearchResponse | { error: string };
          if ("error" in body) throw new Error(body.error);
          setError(null);
          setResult(body);
        })
        .catch((e: unknown) => {
          setError(e instanceof Error ? e.message : "Error de búsqueda");
        });
    }, 220);
    return () => {
      clearTimeout(timer.current);
    };
  }, [q]);

  const lit = [...new Set(result?.items.map((i) => i.section) ?? [])];

  return (
    <section className="relative">
      <div className="pointer-events-none absolute inset-x-0 -top-20 h-[520px]">
        <Galaxy counts={counts} highlight={lit} />
      </div>
      <div className="relative mx-auto max-w-3xl px-5 pt-[380px] text-center sm:pt-[420px]">
        <p className="font-mono text-xs tracking-[0.2em] text-good uppercase">
          {total.toLocaleString("es-CO")} empresas · datos abiertos de Supersociedades
        </p>
        <h1 className="mt-5 text-4xl font-semibold tracking-[-0.03em] text-balance sm:text-6xl">
          ¿Esa empresa está sana? Pregunta y recibe cifras con su fuente.
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-lg text-pretty text-fg-2">
          Liquidez, deuda, márgenes y señales de riesgo de cualquier sociedad que reporte a
          Supersociedades, gratis y con cada número citado al radicado.
        </p>
        <div className="relative mx-auto mt-9 max-w-xl text-left">
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
            }}
            placeholder="Nombre, NIT o sector, p. ej. “transporte de carga en Cali”"
            aria-label="Buscar empresa"
            className="w-full rounded-2xl border border-line-2 bg-bg-2/80 px-5 py-4 text-base shadow-[0_20px_60px_rgb(0_0_0/0.4)] backdrop-blur placeholder:text-fg-3 focus:border-good focus:outline-none"
          />
          {!result && (
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {EXAMPLES.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => {
                    setQ(e);
                  }}
                  className="rounded-full border border-line bg-bg/60 px-3 py-1 text-xs text-fg-2 backdrop-blur transition hover:border-good hover:text-good"
                >
                  {e}
                </button>
              ))}
            </div>
          )}
          {error && <p className="mt-3 text-sm text-alert">{error}</p>}
          {result && (
            <div className="mt-3 overflow-hidden rounded-2xl border border-line bg-bg-2/90 backdrop-blur">
              <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2 font-mono text-[11px] text-fg-3">
                <span>
                  búsqueda{" "}
                  {result.mode === "hybrid"
                    ? "híbrida (palabras + sector)"
                    : result.mode === "nit"
                      ? "por NIT"
                      : "por palabras"}
                </span>
                {result.filters.department && (
                  <span className="rounded bg-good/10 px-1.5 text-good">
                    en {result.filters.department}
                  </span>
                )}
                {result.filters.city && (
                  <span className="rounded bg-good/10 px-1.5 text-good">
                    en {result.filters.city}
                  </span>
                )}
              </div>
              {result.items.length === 0 ? (
                <p className="px-4 py-6 text-sm text-fg-2">
                  Nada por aquí. Prueba con el NIT o menos palabras.
                </p>
              ) : (
                <ul>
                  {result.items.map((i) => (
                    <li key={i.nit}>
                      <Link
                        href={`/empresa/${i.nit}`}
                        className="flex items-center justify-between gap-4 border-b border-line px-4 py-3 transition last:border-0 hover:bg-good/5"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium">{i.name}</p>
                          <p className="truncate text-xs text-fg-3">
                            {i.city} · {SECTIONS[i.section] ?? i.section} · {i.sector}
                          </p>
                        </div>
                        <div className="shrink-0 text-right font-mono text-[11px] text-fg-3">
                          <p>NIT {i.nit}</p>
                          <p className="text-good/80">{i.why}</p>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
