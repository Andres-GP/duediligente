"use client";

import { checkDigit, findNits } from "@duediligente/core/nit";
import { Download, FileUp, ListChecks, LoaderCircle, TrendingDown, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  MAX_COMPANIES,
  change,
  remember,
  severity,
  toCsv,
  type PortfolioResponse,
  type PortfolioRow,
  type Seen,
} from "@/lib/portfolio";
import { titleCase } from "@/lib/text";

const KEY = "duediligente:cartera";
const SAMPLE = "860005224-6\n890.903.939-5\n860025900";

interface Saved {
  text: string;
  seen: Seen;
  at: string;
}

function load(): Saved | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
}

function status(r: PortfolioRow): string {
  if (r.insolvency?.current)
    return {
      liquidation: "En liquidación judicial",
      reorganization: "En reorganización",
      agreement: "Cumpliendo acuerdo de reorganización",
    }[r.insolvency.kind];
  if (!r.name) return "No reporta a Supersociedades";
  if (r.level === null) return "Sin balances recientes";
  if (r.group !== null && r.group >= r.groups - 2) return "Riesgo alto";
  if (r.level === "alert") return "Con alertas";
  if (r.level === "watch" || (r.group !== null && r.group >= r.groups - 4)) return "Para vigilar";
  return "Se ve sana";
}

function tone(r: PortfolioRow): string {
  const s = status(r);
  if (r.insolvency?.current || s === "Riesgo alto" || s === "Con alertas")
    return "bg-alert-soft text-alert";
  if (s === "Para vigilar") return "bg-watch-soft text-watch";
  if (s === "Se ve sana") return "bg-good-soft text-good";
  return "bg-bg-2 text-ink-2";
}

const NEWS = {
  insolvent: "Entró en insolvencia desde tu última revisión",
  worse: "Empeoró desde tu última revisión",
  better: "Mejoró desde tu última revisión",
} as const;

export function Portfolio() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PortfolioResponse | null>(null);
  const [before, setBefore] = useState<Saved | null>(null);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const saved = load();
    if (!saved) return;
    setText(saved.text);
    setBefore(saved);
  }, []);

  const nits = findNits(text);
  const over = nits.length > MAX_COMPANIES;

  const check = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/cartera", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ nits }),
      });
      const body = (await res.json()) as PortfolioResponse & { error?: string };
      if (!res.ok) throw new Error(body.error ?? "No se pudo revisar la lista.");
      const old = load();
      setBefore(old);
      setResult(body);
      try {
        // Companies left out of this list keep what we knew about them.
        const seen = { ...old?.seen, ...remember(body.rows) };
        const saved: Saved = { text, seen, at: new Date().toISOString() };
        localStorage.setItem(KEY, JSON.stringify(saved));
      } catch {
        // Private windows may refuse storage; the check still works.
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo revisar la lista.");
    } finally {
      setBusy(false);
    }
  };

  const rows = result ? [...result.rows].sort((a, b) => severity(b) - severity(a)) : [];
  const insolvent = rows.filter((r) => r.insolvency?.current).length;
  const risky = rows.filter((r) => status(r) === "Riesgo alto").length;

  const download = () => {
    const url = URL.createObjectURL(
      new Blob([toCsv(rows, status)], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "cartera.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div className="mt-10 rounded-2xl bg-surface p-6 shadow-[var(--shadow-card)] ring-1 ring-line sm:p-7">
        <label htmlFor="nits" className="font-medium">
          Pega los NIT de tus clientes o proveedores
        </label>
        <p className="mt-1 text-sm text-ink-2">
          Uno por línea, o la columna de Excel completa. Con o sin puntos y dígito de verificación.
        </p>
        <textarea
          id="nits"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
          }}
          rows={6}
          spellCheck={false}
          placeholder={"860.005.224-6\n890900608"}
          className="mt-4 w-full resize-y rounded-xl bg-bg-2 p-4 font-mono text-sm ring-1 ring-line placeholder:text-ink-3 focus:ring-brand/50 focus:outline-none"
        />
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={busy || nits.length === 0 || over}
            onClick={() => void check()}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand px-4 text-sm font-medium text-bg hover:bg-brand-ink disabled:opacity-40"
          >
            {busy ? (
              <LoaderCircle className="h-4 w-4 animate-spin" />
            ) : (
              <ListChecks className="h-4 w-4" />
            )}
            {busy
              ? "Revisando…"
              : nits.length > 0
                ? `Revisar ${String(nits.length)} ${nits.length === 1 ? "empresa" : "empresas"}`
                : "Revisar"}
          </button>
          <button
            type="button"
            onClick={() => file.current?.click()}
            className="inline-flex h-10 items-center gap-2 rounded-lg px-3 text-sm text-ink-2 ring-1 ring-line hover:text-ink"
          >
            <FileUp className="h-4 w-4" />
            Subir CSV
          </button>
          <input
            ref={file}
            type="file"
            accept=".csv,.txt,text/csv,text/plain"
            className="hidden"
            aria-label="Archivo CSV con los NIT"
            onChange={(e) => {
              const f = e.target.files?.[0];
              // Keep only the NITs: the rest of the file never leaves the browser.
              if (f)
                void f.text().then((t) => {
                  setText(findNits(t).join("\n"));
                });
              e.target.value = "";
            }}
          />
          {!text && (
            <button
              type="button"
              onClick={() => {
                setText(SAMPLE);
              }}
              className="h-10 px-2 text-sm text-ink-2 underline underline-offset-4 hover:text-ink"
            >
              Probar con un ejemplo
            </button>
          )}
        </div>
        {over && (
          <p className="mt-3 text-sm text-watch">
            Son {nits.length}. Revisa máximo {MAX_COMPANIES} a la vez.
          </p>
        )}
        {error && (
          <p role="alert" className="mt-3 text-sm text-alert">
            {error}
          </p>
        )}
        <p className="mt-4 text-xs text-ink-3">
          Tu lista se guarda solo en este navegador. Vuelve cuando quieras y te decimos qué cambió.
        </p>
      </div>

      {result && (
        <section
          aria-live="polite"
          className="mt-5 rounded-2xl bg-surface p-6 shadow-[var(--shadow-card)] ring-1 ring-line sm:p-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold tracking-tight">
              {insolvent === 0 && risky === 0
                ? "Ninguna está en insolvencia ni en riesgo alto"
                : [
                    insolvent > 0 && `${String(insolvent)} en insolvencia`,
                    risky > 0 && `${String(risky)} con riesgo alto`,
                  ]
                    .filter(Boolean)
                    .join(" y ")}
            </h2>
            <button
              type="button"
              onClick={download}
              className="inline-flex h-9 items-center gap-2 rounded-lg px-3 text-sm text-ink-2 ring-1 ring-line hover:text-ink"
            >
              <Download className="h-4 w-4" />
              Descargar para Excel
            </button>
          </div>
          <ul className="mt-5 divide-y divide-line border-t border-line">
            {rows.map((r) => {
              const news = before ? change(r, before.seen) : null;
              return (
                <li key={r.nit} className="py-4">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <div className="min-w-0 grow basis-60">
                      {r.name ? (
                        <Link
                          href={`/empresa/${r.nit}`}
                          className="font-medium underline-offset-4 hover:underline"
                        >
                          {titleCase(r.name)}
                        </Link>
                      ) : (
                        <span className="font-medium">
                          NIT {r.nit}-{checkDigit(r.nit)}
                        </span>
                      )}
                      <p className="mt-0.5 text-sm text-ink-3">
                        {[
                          r.per100 !== null &&
                            !r.insolvency?.current &&
                            `${r.per100.toLocaleString("es-CO")} de cada 100 parecidas entraron en insolvencia`,

                          r.year && `cierre ${String(r.year)}`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-medium whitespace-nowrap ${tone(r)}`}
                    >
                      {status(r)}
                    </span>
                  </div>
                  {r.notes.length > 0 && (
                    <p className="mt-1.5 text-sm text-ink-2">{r.notes.join(". ")}.</p>
                  )}
                  {news && (
                    <p
                      className={`mt-1.5 flex items-center gap-1.5 text-sm ${news === "better" ? "text-good" : "text-alert"}`}
                    >
                      {news === "better" ? (
                        <TrendingUp className="h-4 w-4" />
                      ) : (
                        <TrendingDown className="h-4 w-4" />
                      )}
                      {NEWS[news]}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="mt-4 text-xs text-ink-3">
            Insolvencia según la lista de Supersociedades de {result.asOf}. Una empresa que no
            aparece aquí no está necesariamente bien: muchas pequeñas no reportan.
          </p>
        </section>
      )}
    </>
  );
}
