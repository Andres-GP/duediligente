"use client";

import { ArrowRight, LoaderCircle, MapPin, Search, X } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { initials, titleCase as title } from "@/lib/text";
import { SECTIONS, type SearchResponse } from "@/lib/types";

const Galaxy = dynamic(() => import("./galaxy").then((m) => m.Galaxy), { ssr: false });

const EXAMPLES = ["Bavaria", "logística en Antioquia", "clínicas en Cali", "software", "860005224"];

/** Search first: results under the box, the sectors they belong to light up in the galaxy. */
export function Explorer({ counts, total }: { counts: Record<string, number>; total: number }) {
  const [q, setQ] = useState("");
  const [result, setResult] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const input = useRef<HTMLInputElement>(null);

  // "/" jumps to the search box, like most tools people already use.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing =
        e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if (e.key === "/" && !typing) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    clearTimeout(timer.current);
    const query = q.trim();
    if (query.length < 2) {
      setResult(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    timer.current = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(query)}`)
        .then(async (res) => {
          const body = (await res.json()) as SearchResponse | { error: string };
          if ("error" in body) throw new Error(body.error);
          setError(null);
          setResult(body);
        })
        .catch((e: unknown) => {
          setError(e instanceof Error ? e.message : "No pudimos buscar. Intenta otra vez.");
        })
        .finally(() => {
          setLoading(false);
        });
    }, 200);
    return () => {
      clearTimeout(timer.current);
    };
  }, [q]);

  const lit = [...new Set(result?.items.map((i) => i.section) ?? [])];
  const place = result?.filters.city ?? result?.filters.department;

  return (
    <section
      id="buscar"
      className="mx-auto grid max-w-6xl scroll-mt-20 gap-10 px-5 pt-12 sm:pt-20 lg:grid-cols-[1.1fr_1fr] lg:gap-12"
    >
      <div>
        <p className="inline-flex items-center gap-2 rounded-full bg-surface px-3 py-1 text-[13px] text-ink-2 ring-1 ring-line">
          <span className="h-1.5 w-1.5 rounded-full bg-good" />
          {total.toLocaleString("es-CO")} empresas colombianas, datos oficiales
        </p>
        <h1 className="mt-6 text-[42px] leading-[1.04] font-semibold tracking-[-0.035em] text-balance sm:text-[58px]">
          Revisa a cualquier empresa antes de hacer negocios con ella.
        </h1>
        <p className="mt-5 max-w-lg text-lg leading-relaxed text-pretty text-ink-2">
          Liquidez, deuda, márgenes y alertas de las sociedades que reportan a Supersociedades.
          Gratis, en español y con la fuente de cada número.
        </p>

        <div className="relative mt-8">
          <div className="flex items-center gap-3 rounded-2xl bg-surface px-4 shadow-[var(--shadow-lift)] ring-1 ring-ink-4 focus-within:ring-2 focus-within:ring-brand">
            {loading ? (
              <LoaderCircle className="h-5 w-5 shrink-0 animate-spin text-ink-3" />
            ) : (
              <Search className="h-5 w-5 shrink-0 text-ink-3" />
            )}
            <input
              ref={input}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
              }}
              placeholder="Nombre, NIT o algo como “transporte en Cali”"
              aria-label="Buscar empresa"
              className="h-14 min-w-0 grow bg-transparent text-base placeholder:text-ink-3 focus:outline-none"
            />
            {q ? (
              <button
                type="button"
                aria-label="Borrar búsqueda"
                onClick={() => {
                  setQ("");
                  input.current?.focus();
                }}
                className="grid h-7 w-7 place-items-center rounded-md text-ink-3 hover:bg-bg-2 hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            ) : (
              <kbd className="hidden rounded-md bg-bg-2 px-2 py-0.5 font-mono text-xs text-ink-3 ring-1 ring-line sm:block">
                /
              </kbd>
            )}
          </div>

          {!result && !error && (
            <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
              <span className="text-ink-3">Prueba con</span>
              {EXAMPLES.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => {
                    setQ(e);
                  }}
                  className="rounded-full bg-surface px-3 py-1 text-ink-2 ring-1 ring-line transition hover:text-brand hover:ring-brand/40"
                >
                  {e}
                </button>
              ))}
            </div>
          )}
          {error && (
            <p className="mt-3 rounded-xl bg-alert-soft px-4 py-3 text-sm text-alert">{error}</p>
          )}
          {result && (
            <div className="mt-3 overflow-hidden rounded-2xl bg-surface shadow-[var(--shadow-card)] ring-1 ring-line">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-2.5 text-xs text-ink-3">
                <span>
                  {result.items.length} {result.items.length === 1 ? "resultado" : "resultados"}
                  {result.mode === "nit" && " por NIT"}
                  {result.mode === "hybrid" && " · también por sector parecido"}
                </span>
                {place && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 font-medium text-brand">
                    <MapPin className="h-3 w-3" />
                    {title(place)}
                  </span>
                )}
              </div>
              {result.items.length === 0 ? (
                <div className="px-4 py-8 text-center">
                  <p className="font-medium">No encontramos nada con eso</p>
                  <p className="mt-1 text-sm text-ink-2">
                    Prueba con el NIT, menos palabras o sin la ciudad.
                  </p>
                </div>
              ) : (
                <ul className="max-h-[420px] divide-y divide-line overflow-auto">
                  {result.items.map((i) => (
                    <li key={i.nit}>
                      <Link
                        href={`/empresa/${i.nit}`}
                        className="group flex items-center gap-4 px-4 py-3.5 transition hover:bg-bg"
                      >
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-bg-2 font-display text-sm font-semibold text-ink-2">
                          {initials(i.name)}
                        </span>
                        <div className="min-w-0 grow">
                          <p className="truncate font-medium">{title(i.name)}</p>
                          <p className="truncate text-sm text-ink-3">
                            {title(i.city)} · {SECTIONS[i.section] ?? i.section} · NIT {i.nit}
                          </p>
                        </div>
                        <ArrowRight className="h-4 w-4 shrink-0 text-ink-3 transition group-hover:translate-x-0.5 group-hover:text-brand" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="relative hidden lg:block">
        <div className="sticky top-24 overflow-hidden rounded-[28px] bg-surface shadow-[var(--shadow-card)] ring-1 ring-line">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5 text-sm">
            <span className="font-medium">Todas las empresas, por sector</span>
            <span className="text-ink-3">un punto, una empresa</span>
          </div>
          <div className="h-[420px] bg-[radial-gradient(circle_at_50%_40%,var(--brand-soft),transparent_70%)]">
            <Galaxy counts={counts} highlight={lit} />
          </div>
          <div className="flex min-h-14 flex-wrap items-center gap-1.5 border-t border-line px-5 py-3 text-xs">
            {lit.length > 0 ? (
              lit.map((s) => (
                <span
                  key={s}
                  className="rounded-full bg-brand px-2.5 py-0.5 font-medium text-white"
                >
                  {SECTIONS[s] ?? s}
                </span>
              ))
            ) : (
              <span className="text-ink-3">
                Busca algo y se iluminan los sectores de los resultados.
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
