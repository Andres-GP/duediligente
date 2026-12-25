"use client";

import { ArrowRight, ArrowUp, BadgeCheck, CircleAlert, LoaderCircle, Sparkles } from "lucide-react";
import Link from "next/link";
import { Rich } from "./rich";
import { useState } from "react";
import { titleCase } from "@/lib/text";
import { LIMITS, type AskResponse } from "@/lib/types";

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
        { role: "model" as const, text: (t.response?.answer ?? "").slice(0, LIMITS.answer) },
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
      next = { question: q, error: "No hubo respuesta. Revisa tu conexión e intenta otra vez." };
    }
    setTurns((prev) => [...prev.slice(0, -1), next]);
    setBusy(false);
  }

  return (
    <div className="overflow-hidden rounded-2xl bg-surface shadow-[var(--shadow-card)] ring-1 ring-line">
      <div className="flex items-center gap-3 border-b border-line px-5 py-4 sm:px-7">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-surface-2 text-brand ring-1 ring-line">
          <Sparkles className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="font-medium">Analista</p>
          <p className="truncate text-sm text-ink-3">
            {intro ?? "Busca, lee y compara empresas por ti."}
          </p>
        </div>
      </div>

      <div className="space-y-6 px-5 py-6 sm:px-7" aria-live="polite">
        {turns.length === 0 && (
          <div>
            <p className="text-sm text-ink-3">Puedes empezar con:</p>
            <div className="mt-3 grid gap-2">
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={busy || !enabled}
                  onClick={() => void ask(s)}
                  className="group flex items-center justify-between gap-3 rounded-2xl bg-bg px-4 py-3 text-left text-[15px] ring-1 ring-line transition hover:ring-brand/40 disabled:opacity-50"
                >
                  {s}
                  <ArrowRight className="h-4 w-4 shrink-0 text-ink-3 transition group-hover:translate-x-0.5 group-hover:text-brand" />
                </button>
              ))}
            </div>
          </div>
        )}

        {turns.map((t, i) => (
          <div key={i} className="space-y-3">
            <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-surface-2 px-4 py-2.5 text-[15px] text-ink ring-1 ring-line">
              {t.question}
            </p>
            {!t.response && !t.error && (
              <p className="flex w-fit items-center gap-2 rounded-2xl rounded-bl-md bg-bg-2 px-4 py-3 text-sm text-ink-2">
                <LoaderCircle className="h-4 w-4 animate-spin" />
                Leyendo los estados financieros…
              </p>
            )}
            {t.error && (
              <p className="flex w-fit max-w-[85%] items-start gap-2 rounded-2xl rounded-bl-md bg-alert-soft px-4 py-3 text-sm text-alert">
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                {t.error}
              </p>
            )}
            {t.response && (
              <div className="max-w-[94%] rounded-2xl rounded-bl-md bg-bg-2 px-4 py-4">
                <p className="text-xs text-ink-3">
                  {t.response.steps.map((s) => TOOL_LABEL[s.tool] ?? s.tool).join(" · ")}
                </p>
                <div className="mt-2 text-[15px] leading-relaxed whitespace-pre-wrap">
                  <Rich text={t.response.answer} />
                </div>
                {t.response.companies.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {t.response.companies.map((c) => (
                      <Link
                        key={c.nit}
                        href={`/empresa/${c.nit}`}
                        className="inline-flex items-center gap-1 rounded-full bg-surface px-3 py-1 text-sm ring-1 ring-line hover:text-brand hover:ring-brand/40"
                      >
                        {titleCase(c.name)}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    ))}
                  </div>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-ink-4/60 pt-3 text-xs">
                  {t.response.grounded ? (
                    <span className="flex items-center gap-1 font-medium text-good">
                      <BadgeCheck className="h-3.5 w-3.5" />
                      Cifras y radicados verificados
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 font-medium text-alert">
                      <CircleAlert className="h-3.5 w-3.5" />
                      Revisa estas cifras: {t.response.ungrounded.join(", ")}
                    </span>
                  )}
                  <span
                    className="ml-auto text-ink-3 tabular"
                    title={`${String(t.response.trace.calls)} llamadas al modelo · ${String(t.response.trace.inputTokens + t.response.trace.outputTokens)} tokens · ${t.response.trace.model}`}
                  >
                    {(t.response.trace.latencyMs / 1000).toFixed(1)} s · $
                    {t.response.trace.costUsd.toFixed(2)}
                  </span>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="border-t border-line bg-bg/60 px-5 py-4 sm:px-7">
        {enabled ? (
          <form
            className="flex items-center gap-2 rounded-2xl bg-surface p-1.5 pl-4 ring-1 ring-ink-4 focus-within:ring-2 focus-within:ring-brand"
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
              placeholder={turns.length ? "Sigue preguntando…" : "Escribe tu pregunta…"}
              aria-label="Pregunta"
              className="min-w-0 grow bg-transparent text-[15px] placeholder:text-ink-3 focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Preguntar"
              disabled={busy || question.trim().length < 2}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand text-bg transition hover:bg-brand-ink disabled:opacity-40"
            >
              {busy ? (
                <LoaderCircle className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowUp className="h-4 w-4" />
              )}
            </button>
          </form>
        ) : (
          <p className="text-sm text-ink-3">
            El analista se está configurando. Mientras tanto, la búsqueda y las fichas funcionan
            completas.
          </p>
        )}
      </div>
    </div>
  );
}
