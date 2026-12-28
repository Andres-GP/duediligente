import {
  PROCEEDINGS,
  RATIOS,
  cityName,
  assess,
  formatCop,
  growth,
  ratios,
  type Filing,
  type Level,
  type LineName,
  type RatioName,
} from "@duediligente/core";
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  ChartColumn,
  CircleAlert,
  CircleCheck,
  Eye,
  FileText,
  Gavel,
  Sigma,
  type LucideIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Remember } from "@/components/remember";
import { notFound } from "next/navigation";
import { Analyst } from "@/components/analyst";
import { RiskCard, SectorCard } from "@/components/risk-card";
import { Trend } from "@/components/trend";
import { MONTHS } from "@/lib/divisions";
import { getData, getInsolvencies } from "@/lib/server/data";
import { initials, titleCase } from "@/lib/text";

export const revalidate = 86400;

type Params = Promise<{ nit: string }>;

const LEVEL: Record<
  Level,
  { label: string; tone: string; soft: string; icon: LucideIcon; summary: string }
> = {
  good: {
    label: "Se ve sana",
    tone: "text-good",
    soft: "bg-good-soft",
    icon: CircleCheck,
    summary: "No vemos alertas importantes en su último cierre.",
  },
  watch: {
    label: "Para vigilar",
    tone: "text-watch",
    soft: "bg-watch-soft",
    icon: Eye,
    summary: "Hay cosas que conviene mirar con calma antes de comprometerse.",
  },
  alert: {
    label: "Con alertas",
    tone: "text-alert",
    soft: "bg-alert-soft",
    icon: CircleAlert,
    summary: "Tiene señales serias. Pide garantías o revisa a fondo antes de dar crédito.",
  },
};

async function load(nit: string) {
  if (!/^\d{6,12}$/.test(nit)) return null;
  const data = getData();
  const [profile, filings] = await Promise.all([data.profile(nit), data.filings(nit)]);
  const company = data.index.byNit(nit);
  const insolvency = data.insolvency(nit);
  if (!profile && filings.length === 0 && !insolvency) return null;
  // Already in a proceeding: a forecast adds nothing.
  const risk = insolvency?.current ? null : data.risk(filings);
  return { profile, filings, company, insolvency, risk };
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { nit } = await params;
  const company = getData().index.byNit(nit);
  return {
    title: company ? `${titleCase(company.name)} · DueDiligente` : "Empresa · DueDiligente",
  };
}

/** "2024-03" is "marzo de 2024"; a bare year stays as it is. */
function monthName(at: string): string {
  const [y = "", m] = at.split("-");
  return m ? `${MONTHS[Number(m) - 1] ?? ""} de ${y}` : y;
}

function cell(f: Filing, name: RatioName): string {
  const r = ratios(f).find((x) => x.name === name);
  if (!r) return "—";
  return `${r.value.toLocaleString("es-CO")}${{ "%": " %", x: "x", d: " días" }[r.unit]}`;
}

function Change({ value }: { value: number | null }) {
  if (value === null) return null;
  const up = value >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-medium ${up ? "bg-good-soft text-good" : "bg-alert-soft text-alert"}`}
    >
      <Icon className="h-3 w-3" />
      {up ? "+" : ""}
      {value.toLocaleString("es-CO")} %
    </span>
  );
}

export default async function CompanyPage({ params }: { params: Params }) {
  const { nit } = await params;
  const found = await load(nit);
  if (!found) notFound();
  const { profile, filings, company, insolvency, risk } = found;
  const rawName = profile?.name ?? company?.name ?? `NIT ${nit}`;
  const name = titleCase(rawName);
  const health = assess(filings, profile, { insolvency, risk });
  const recent = filings.slice(0, 3);
  const last = filings[0];
  const prev = filings[1];
  const level = LEVEL[health.level];
  const LevelIcon = level.icon;
  const tally = (l: Level) => health.signals.filter((s) => s.level === l).length;
  const city = company ? titleCase(cityName(company.city, company.department)) : null;
  const sector = profile?.ciiu ?? company?.sector ?? null;
  const status = profile?.status ?? company?.status ?? null;

  const kpis: { label: string; line: LineName }[] = [
    { label: "Ingresos", line: "revenue" },
    { label: "Ganancia neta", line: "netIncome" },
    { label: "Activos", line: "totalAssets" },
    { label: "Patrimonio", line: "equity" },
  ];

  return (
    <main className="mx-auto max-w-6xl px-5 pt-8">
      <Remember nit={nit} name={rawName} city={city ?? ""} />
      <Link
        href="/#buscar"
        className="inline-flex items-center gap-1.5 text-sm text-ink-2 hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" />
        Buscar otra empresa
      </Link>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_360px]">
        <div className="flex items-start gap-5 rounded-2xl bg-surface p-6 shadow-[var(--shadow-card)] ring-1 ring-line sm:p-8">
          <span className="hidden h-16 w-16 shrink-0 place-items-center rounded-xl bg-surface-2 font-display text-xl font-semibold text-brand ring-1 ring-line sm:grid">
            {initials(rawName)}
          </span>
          <div className="min-w-0">
            <h1 className="text-3xl font-semibold tracking-[-0.03em] text-balance sm:text-[40px] sm:leading-tight">
              {name}
            </h1>
            <div className="mt-4 flex flex-wrap gap-2 text-sm">
              <span className="rounded-full bg-bg-2 px-3 py-1 text-ink-2">NIT {nit}</span>
              {city && <span className="rounded-full bg-bg-2 px-3 py-1 text-ink-2">{city}</span>}
              {status && (
                <span className="rounded-full bg-bg-2 px-3 py-1 text-ink-2">
                  {titleCase(status)}
                </span>
              )}
            </div>
            {sector && <p className="mt-4 text-sm leading-relaxed text-ink-2">{sector}</p>}
          </div>
        </div>

        {last && (
          <div className={`rounded-2xl p-6 sm:p-8 ${level.soft}`}>
            <p className="text-sm text-ink-2">Según el cierre {last.cutoff.slice(0, 4)}</p>
            <p
              className={`mt-2 flex items-center gap-2 font-display text-3xl font-semibold tracking-tight ${level.tone}`}
            >
              <LevelIcon className="h-7 w-7" />
              {level.label}
            </p>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-2">{level.summary}</p>
            <div className="mt-5 flex flex-wrap gap-2 text-xs font-medium">
              {tally("alert") > 0 && (
                <span className="rounded-full bg-surface px-2.5 py-1 text-alert">
                  {tally("alert")} {tally("alert") === 1 ? "alerta" : "alertas"}
                </span>
              )}
              {tally("watch") > 0 && (
                <span className="rounded-full bg-surface px-2.5 py-1 text-watch">
                  {tally("watch")} para vigilar
                </span>
              )}
              {tally("good") > 0 && (
                <span className="rounded-full bg-surface px-2.5 py-1 text-good">
                  {tally("good")} a favor
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {insolvency && (
        <div
          className={`mt-5 rounded-2xl p-6 sm:p-7 ${insolvency.current ? "bg-alert-soft" : "bg-bg-2 ring-1 ring-line"}`}
        >
          <p className="flex items-center gap-2.5 text-lg font-semibold tracking-tight">
            <Gavel className={`h-5 w-5 ${insolvency.current ? "text-alert" : "text-ink-2"}`} />
            {insolvency.current
              ? PROCEEDINGS[insolvency.kind].title
              : "Tuvo un proceso de insolvencia"}
          </p>
          <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-ink-2">
            {insolvency.current
              ? PROCEEDINGS[insolvency.kind].detail
              : `Salió de la lista después de ${monthName(insolvency.seen)}. Pregunta cómo terminó antes de darle crédito.`}
          </p>
          <p className="mt-3 text-xs text-ink-3">
            {insolvency.opened && `Abierto en ${monthName(insolvency.opened)}. `}
            Lista de insolvencia de Supersociedades, corte {monthName(getInsolvencies().asOf)}.
          </p>
        </div>
      )}

      {!last ? (
        <div className="mt-6 rounded-2xl bg-surface p-8 text-center shadow-[var(--shadow-card)] ring-1 ring-line">
          <p className="font-medium">Sin estados financieros recientes</p>
          <p className="mt-1 text-ink-2">
            Esta empresa no ha reportado cierres de fin de año en los últimos seis años.
          </p>
        </div>
      ) : (
        <>
          <section className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {kpis.map(({ label, line }) => {
              const v = last.lines[line];
              return (
                <div
                  key={line}
                  className="rounded-2xl bg-surface p-5 shadow-[var(--shadow-card)] ring-1 ring-line sm:p-6"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm text-ink-3">{label}</p>
                    <Change value={growth(last, prev, line)} />
                  </div>
                  <p
                    className={`mt-2 text-2xl font-semibold tracking-tight sm:text-[28px] ${v && v.value < 0 ? "text-alert" : ""}`}
                  >
                    {v ? formatCop(v.value) : "—"}
                  </p>
                  {v && (
                    <p
                      className="mt-1.5 truncate text-xs text-ink-3"
                      title="Radicado en Supersociedades"
                    >
                      Radicado {v.filing}
                    </p>
                  )}
                </div>
              );
            })}
          </section>

          <div className="mt-5 grid items-start gap-5 lg:grid-cols-[1fr_1.15fr]">
            <section className="rounded-2xl bg-surface p-6 shadow-[var(--shadow-card)] ring-1 ring-line sm:p-7">
              <h2 className="flex items-center gap-2.5 text-lg font-semibold tracking-tight">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-bg-2 text-ink-2">
                  <CircleAlert className="h-4 w-4" />
                </span>
                Lo que hay que saber
              </h2>
              {health.signals.length === 0 ? (
                <p className="mt-5 text-ink-2">Sin señales destacadas con los datos disponibles.</p>
              ) : (
                <ul className="mt-5 space-y-2.5">
                  {[...health.signals]
                    .sort(
                      (a, b) =>
                        ["alert", "watch", "good"].indexOf(a.level) -
                        ["alert", "watch", "good"].indexOf(b.level),
                    )
                    .map((s) => {
                      const L = LEVEL[s.level];
                      const Icon = L.icon;
                      return (
                        <li key={s.id} className={`flex gap-3 rounded-2xl p-4 ${L.soft}`}>
                          <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${L.tone}`} />
                          <div className="min-w-0">
                            <p className="font-medium">{s.title}</p>
                            <p className="mt-0.5 text-sm leading-relaxed text-ink-2">{s.detail}</p>
                          </div>
                        </li>
                      );
                    })}
                </ul>
              )}
            </section>
            <section className="rounded-2xl bg-surface p-6 shadow-[var(--shadow-card)] ring-1 ring-line sm:p-7">
              <h2 className="flex items-center gap-2.5 text-lg font-semibold tracking-tight">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-bg-2 text-ink-2">
                  <ChartColumn className="h-4 w-4" />
                </span>
                Ingresos y ganancia, año a año
              </h2>
              <Trend
                points={[...filings].reverse().map((f, i, arr) => ({
                  year: f.cutoff.slice(0, 4),
                  revenue: f.lines.revenue?.value ?? null,
                  netIncome: f.lines.netIncome?.value ?? null,
                  growth: growth(f, arr[i - 1], "revenue"),
                }))}
              />
            </section>
          </div>

          <div className={`mt-5 grid items-start gap-5 ${risk ? "lg:grid-cols-2" : ""}`}>
            {risk && <RiskCard risk={risk} />}
            <SectorCard filing={last} ciiu={sector} />
          </div>

          <section className="mt-5 rounded-2xl bg-surface p-6 shadow-[var(--shadow-card)] ring-1 ring-line sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="flex items-center gap-2.5 text-lg font-semibold tracking-tight">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-bg-2 text-ink-2">
                  <Sigma className="h-4 w-4" />
                </span>
                Indicadores
              </h2>
              <p className="text-sm text-ink-3">Calculados con código, con la fórmula a la vista</p>
            </div>
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[620px] text-sm">
                <thead>
                  <tr className="text-left text-ink-3">
                    <th className="pb-3 font-normal">Indicador</th>
                    {recent.map((f) => (
                      <th key={f.cutoff} className="pb-3 pl-4 text-right font-normal">
                        <span className="block font-medium text-ink">{f.cutoff.slice(0, 4)}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line border-t border-line">
                  {(Object.keys(RATIOS) as RatioName[]).map((r) => (
                    <tr key={r} className="hover:bg-bg">
                      <td className="py-3.5 pr-4">
                        <span className="block font-medium">{RATIOS[r].label}</span>
                        <span className="text-xs text-ink-3">{RATIOS[r].formula}</span>
                      </td>
                      {recent.map((f) => (
                        <td key={f.cutoff} className="py-3.5 pl-4 text-right font-mono tabular">
                          {cell(f, r)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-4 text-xs text-ink-3">
              {recent.map((f) => (
                <span key={f.filing} className="inline-flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5" />
                  {f.cutoff.slice(0, 4)}: radicado {f.filing}
                </span>
              ))}
              <span>
                Estados {last.entryPoint}. Reportados en miles de pesos, mostrados en pesos.
              </span>
            </div>
          </section>
        </>
      )}

      <section className="mt-5">
        <Analyst
          enabled={Boolean(process.env.GEMINI_API_KEY)}
          intro={`Pregunta lo que quieras sobre ${name}, o compárala con otras empresas.`}
          suggestions={[
            `¿Está sana ${name}? Explícamelo simple.`,
            `¿Le darías crédito a 90 días a ${name}? ¿Qué riesgos ves?`,
            `Compara ${name} con otras empresas de su sector`,
          ]}
        />
      </section>
    </main>
  );
}
