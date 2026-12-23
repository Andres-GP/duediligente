"use client";

import Link from "next/link";
import { useState } from "react";
import type { AskResponse } from "@/lib/types";

const TOOL_LABEL: Record<string, string> = {
  search_companies: "Buscó empresas",
  company_report: "Leyó estados financieros",
  compare_companies: "Comparó empresas",
};

interface Turn {
  readonly question: string;
  readonly response?: AskResponse;
  readonly error?: string;
}

/** Chat with the analyst agent. Follow-ups keep the last turns as context. */
export function Analyst({
  enabled,
  suggestions,
  intro,
}: {
  enabled: boolean;
  suggestions: readonly string[];
  intro?: string;
}) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);

  async function ask(q: string) {
    setBusy(true);
    setQuestion("");
    const history = turns
      .filter((t) => t.response)
      .slice(-3)
      .flatMap((t) => [
        { role: "user" as const, text: t.question },
        { role: "model" as const, text: t.response?.answer ?? "" },
      ]);
    setTurns((prev) => [...prev, { question: q }]);
    let next: Turn;
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: q, history }),
      });
      const body = (await res.json()) as AskResponse | { error: string };
      next = "error" in body ? { question: q, error: body.error } : { question: q, response: body };
    } catch {
      next = { question: q, error: "No hubo respuesta. Revisa tu conexión." };
    }
    setTurns((prev) => [...prev.slice(0, -1), next]);
    setBusy(false);
  }

  return (
    <section className="rounded-3xl border border-line bg-panel p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[11px] tracking-[0.2em] text-fg-3 uppercase">
          Analista con IA
        </p>
        <span className="rounded-full border border-line px-2.5 py-0.5 font-mono text-[11px] text-fg-3">
          cada cifra citada al radicado
        </span>
      </div>
      {intro && <p className="mt-3 text-fg-2">{intro}</p>}

      <div className="mt-5 space-y-6" aria-live="polite">
        {turns.map((t, i) => (
          <div key={i} className="space-y-3">
            <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-good/10 px-4 py-2.5 text-[15px] text-fg">
              {t.question}
            </p>
            {!t.response && !t.error && (
              <p className="font-mono text-xs text-fg-3">Leyendo los estados financieros…</p>
            )}
            {t.error && <p className="text-sm text-alert">{t.error}</p>}
            {t.response && (
              <div className="space-y-3">
                <ol className="flex flex-wrap gap-1.5 font-mono text-[11px] text-fg-3">
                  {t.response.steps.map((s, k) => (
                    <li key={k} className="rounded-md border border-line px-2 py-0.5">
                      {TOOL_LABEL[s.tool] ?? s.tool}
                    </li>
                  ))}
                </ol>
                <div className="text-[15px] leading-relaxed whitespace-pre-wrap text-fg">
                  {t.response.answer}
                </div>
                <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3 text-[11px]">
                  {t.response.grounded ? (
                    <span className="rounded-full bg-good/10 px-2.5 py-0.5 font-mono text-good">
                      ✓ cifras y radicados verificados contra los datos
                    </span>
                  ) : (
                    <span className="rounded-full bg-alert/10 px-2.5 py-0.5 font-mono text-alert">
                      sin verificar: {t.response.ungrounded.join(", ")}
                    </span>
                  )}
                  {t.response.companies.map((c) => (
                    <Link
                      key={c.nit}
                      href={`/empresa/${c.nit}`}
                      className="rounded-full border border-line px-2.5 py-0.5 text-fg-2 hover:border-good hover:text-good"
                    >
                      {c.name} →
                    </Link>
                  ))}
                  <span className="ml-auto font-mono text-fg-3 tabular">
                    {t.response.trace.calls} llamadas ·{" "}
                    {t.response.trace.inputTokens + t.response.trace.outputTokens} tokens ·{" "}
                    {(t.response.trace.latencyMs / 1000).toFixed(1)} s · $
                    {t.response.trace.costUsd.toFixed(2)}
                  </span>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {enabled ? (
        <>
          <form
            className="mt-5 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (question.trim().length > 1 && !busy) void ask(question.trim());
            }}
          >
            <input
              value={question}
              onChange={(e) => {
                setQuestion(e.target.value);
              }}
              maxLength={1000}
              placeholder="Pregunta en español o en inglés"
              aria-label="Pregunta"
              className="min-w-0 grow rounded-full border border-line-2 bg-bg-2 px-4 py-3 text-sm placeholder:text-fg-3 focus:border-good focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || question.trim().length < 2}
              className="rounded-full bg-good px-5 text-sm font-medium text-bg transition hover:bg-good/85 disabled:opacity-40"
            >
              {busy ? "…" : "Preguntar"}
            </button>
          </form>
          {turns.length === 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={busy}
                  onClick={() => void ask(s)}
                  className="rounded-full border border-line px-3 py-1 text-xs text-fg-2 transition hover:border-good hover:text-good"
                >
                  {s}
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <p className="mt-4 text-sm text-fg-3">
          El analista no está configurado en este servidor. La búsqueda y las fichas sí funcionan.
        </p>
      )}
      <p className="mt-4 text-[11px] text-fg-3">
        Información de estados financieros públicos, no una calificación de crédito ni asesoría
        financiera.
      </p>
    </section>
  );
}
