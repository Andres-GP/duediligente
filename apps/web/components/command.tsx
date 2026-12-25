"use client";

import {
  ArrowRight,
  Building2,
  CornerDownLeft,
  History,
  LoaderCircle,
  Search,
  Sparkles,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { readRecent, type Recent } from "@/lib/recent";
import { titleCase } from "@/lib/text";
import type { SearchResponse } from "@/lib/types";

type Item =
  | { kind: "company"; nit: string; name: string; meta: string; group: string }
  | { kind: "action"; id: string; label: string; href: string; group: string };

const ACTIONS: readonly Item[] = [
  {
    kind: "action",
    id: "ask",
    label: "Preguntarle al analista",
    href: "/#analista",
    group: "Acciones",
  },
  {
    kind: "action",
    id: "bavaria",
    label: "Ver un ejemplo: Bavaria",
    href: "/empresa/860005224",
    group: "Acciones",
  },
  {
    kind: "action",
    id: "faq",
    label: "Cómo se calculan las señales",
    href: "/#preguntas",
    group: "Acciones",
  },
];

/** Opens the palette from anywhere: a button can dispatch this event. */
export const OPEN_EVENT = "dd:command";

/**
 * Global ⌘K palette. Recents and actions before typing, live company search
 * after, arrows to move, Enter to open, Esc to close.
 */
export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [recent, setRecent] = useState<Recent[]>([]);
  const [result, setResult] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);

  const show = useCallback(() => {
    setRecent(readRecent());
    setOpen(true);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) setOpen(false);
        else show();
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, show);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_EVENT, show);
    };
  }, [open, show]);

  useEffect(() => {
    if (open) {
      setQ("");
      setResult(null);
      setActive(0);
      requestAnimationFrame(() => input.current?.focus());
    }
  }, [open]);

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) {
      setResult(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(query)}`, { signal: ctrl.signal })
        .then(async (res) => (await res.json()) as SearchResponse | { error: string })
        .then((body) => {
          setResult("error" in body ? null : body);
          setActive(0);
        })
        .catch(() => undefined)
        .finally(() => {
          if (!ctrl.signal.aborted) setLoading(false);
        });
    }, 160);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  const items = useMemo<Item[]>(() => {
    if (result) {
      return result.items.map((i) => ({
        kind: "company",
        nit: i.nit,
        name: titleCase(i.name),
        meta: `${titleCase(i.city)} · NIT ${i.nit}`,
        group: "Empresas",
      }));
    }
    return [
      ...recent.map((r): Item => ({
        kind: "company",
        nit: r.nit,
        name: titleCase(r.name),
        meta: `${titleCase(r.city)} · NIT ${r.nit}`,
        group: "Vistas hace poco",
      })),
      ...ACTIONS,
    ];
  }, [result, recent]);

  function go(item: Item | undefined) {
    if (!item) return;
    setOpen(false);
    // The router ignores a push to the hash already in the URL, so scroll by hand on the home page.
    const section =
      item.kind === "action" && item.href.startsWith("/#") && window.location.pathname === "/"
        ? document.getElementById(item.href.slice(2))
        : null;
    if (section) {
      section.scrollIntoView();
      return;
    }
    router.push(item.kind === "company" ? `/empresa/${item.nit}` : item.href);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") setOpen(false);
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next =
        (active + (e.key === "ArrowDown" ? 1 : -1) + items.length) % Math.max(items.length, 1);
      setActive(next);
      list.current
        ?.querySelector(`[data-index="${String(next)}"]`)
        ?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(items[active]);
    }
  }

  if (!open) return null;

  let lastGroup = "";
  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-[12vh] backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Buscar"
        onKeyDown={onKeyDown}
        className="w-full max-w-xl overflow-hidden rounded-xl bg-surface shadow-[var(--shadow-lift)] ring-1 ring-ink-4"
      >
        <div className="flex items-center gap-3 border-b border-line px-4">
          {loading ? (
            <LoaderCircle className="h-4 w-4 shrink-0 animate-spin text-ink-3" />
          ) : (
            <Search className="h-4 w-4 shrink-0 text-ink-3" />
          )}
          <input
            ref={input}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
            }}
            role="combobox"
            aria-expanded="true"
            aria-controls="command-list"
            aria-activedescendant={items[active] ? `cmd-${String(active)}` : undefined}
            placeholder="Empresa, NIT o “clínicas en Cali”"
            className="h-12 min-w-0 grow bg-transparent text-[15px] placeholder:text-ink-3 focus:outline-none"
          />
          <kbd className="mono rounded bg-bg-2 px-1.5 py-0.5 text-[11px] text-ink-3 ring-1 ring-line">
            esc
          </kbd>
        </div>

        <ul
          id="command-list"
          ref={list}
          role="listbox"
          className="max-h-[52vh] overflow-y-auto p-2"
        >
          {items.length === 0 && (
            <li className="px-3 py-8 text-center text-sm text-ink-3">
              {loading ? "Buscando…" : "Nada con ese nombre. Prueba con el NIT."}
            </li>
          )}
          {items.map((item, i) => {
            const header = item.group !== lastGroup ? item.group : null;
            lastGroup = item.group;
            const on = i === active;
            const Icon =
              item.kind === "action"
                ? Sparkles
                : item.group === "Vistas hace poco"
                  ? History
                  : Building2;
            return (
              <li key={item.kind === "company" ? `c${item.nit}${item.group}` : item.id}>
                {header && (
                  <p className="mono px-3 pt-3 pb-1.5 text-[11px] tracking-wider text-ink-3 uppercase">
                    {header}
                  </p>
                )}
                <button
                  type="button"
                  id={`cmd-${String(i)}`}
                  data-index={i}
                  role="option"
                  aria-selected={on}
                  onMouseMove={() => {
                    setActive(i);
                  }}
                  onClick={() => {
                    go(item);
                  }}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm ${
                    on ? "bg-surface-2 text-ink" : "text-ink-2"
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${on ? "text-brand" : "text-ink-3"}`} />
                  <span className="min-w-0 grow truncate">
                    {item.kind === "company" ? item.name : item.label}
                  </span>
                  {item.kind === "company" && (
                    <span className="mono hidden shrink-0 text-xs text-ink-3 sm:block">
                      {item.meta}
                    </span>
                  )}
                  {on && <ArrowRight className="h-3.5 w-3.5 shrink-0 text-ink-3" />}
                </button>
              </li>
            );
          })}
        </ul>

        <div className="flex items-center gap-4 border-t border-line bg-bg-2/60 px-4 py-2 text-[11px] text-ink-3">
          <span className="flex items-center gap-1.5">
            <kbd className="mono rounded bg-surface-2 px-1 ring-1 ring-line">↑↓</kbd> moverse
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="mono grid place-items-center rounded bg-surface-2 px-1 py-0.5 ring-1 ring-line">
              <CornerDownLeft className="h-3 w-3" />
            </kbd>
            abrir
          </span>
          <span className="ml-auto">44.499 empresas · Supersociedades</span>
        </div>
      </div>
    </div>
  );
}

/** Nav trigger that looks like a search field. */
export function CommandButton({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      aria-label="Buscar empresa"
      onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}
      className={`flex h-9 items-center gap-2 rounded-lg bg-surface pr-1.5 pl-3 text-sm text-ink-3 ring-1 ring-line transition hover:text-ink-2 hover:ring-ink-4 ${className}`}
    >
      <Search className="h-4 w-4" />
      <span className="hidden sm:inline">Buscar empresa</span>
      <kbd className="mono ml-2 hidden rounded bg-bg-2 px-1.5 py-0.5 text-[11px] ring-1 ring-line sm:block">
        ⌘K
      </kbd>
    </button>
  );
}
