import {
  RATIOS,
  cityName,
  assess,
  formatCop,
  growth,
  ratios,
  type Filing,
  type Level,
  type RatioName,
} from "@duediligente/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Analyst } from "@/components/analyst";
import { Trend } from "@/components/trend";
import { getData } from "@/lib/server/data";

export const revalidate = 86400;

type Params = Promise<{ nit: string }>;

const LEVEL: Record<Level, { label: string; className: string }> = {
  good: { label: "Se ve sana", className: "bg-good/10 text-good border-good/30" },
  watch: { label: "Para vigilar", className: "bg-watch/10 text-watch border-watch/30" },
  alert: { label: "Con alertas", className: "bg-alert/10 text-alert border-alert/30" },
};

async function load(nit: string) {
  if (!/^\d{6,12}$/.test(nit)) return null;
  const data = getData();
  const [profile, filings] = await Promise.all([data.profile(nit), data.filings(nit)]);
  const company = data.index.byNit(nit);
  if (!profile && filings.length === 0) return null;
  return { profile, filings, company };
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { nit } = await params;
  const company = getData().index.byNit(nit);
  return { title: company ? `${company.name} · DueDiligente` : "Empresa · DueDiligente" };
}

function cell(f: Filing, name: RatioName): string {
  const r = ratios(f).find((x) => x.name === name);
  if (!r) return "—";
  return r.unit === "%"
    ? `${r.value.toLocaleString("es-CO")} %`
    : `${r.value.toLocaleString("es-CO")}x`;
}

export default async function CompanyPage({ params }: { params: Params }) {
  const { nit } = await params;
  const found = await load(nit);
  if (!found) notFound();
  const { profile, filings, company } = found;
  const name = profile?.name ?? company?.name ?? `NIT ${nit}`;
  const health = assess(filings, profile);
  const recent = filings.slice(0, 3);
  const last = filings[0];
  const level = LEVEL[health.level];

  return (
    <main className="mx-auto max-w-6xl px-5 pt-10">
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div className="min-w-0">
          <p className="font-mono text-xs text-fg-3">NIT {nit}</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-balance sm:text-5xl">
            {name}
          </h1>
          <p className="mt-3 text-fg-2">
            {[
              company && cityName(company.city, company.department).toUpperCase(),
              profile?.ciiu ?? company?.sector,
              profile?.status ?? company?.status,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        {last && (
          <div className={`rounded-2xl border px-5 py-4 ${level.className}`}>
            <p className="font-mono text-[11px] tracking-[0.2em] uppercase opacity-80">
              Cierre {last.cutoff.slice(0, 4)}
            </p>
            <p className="mt-1 text-2xl font-semibold">{level.label}</p>
          </div>
        )}
      </div>

      {!last ? (
        <p className="mt-10 rounded-2xl border border-line p-6 text-fg-2">
          No hay estados financieros de fin de año en los últimos seis años para esta empresa.
        </p>
      ) : (
        <>
          <section className="mt-10 grid gap-3 sm:grid-cols-4">
            {[
              ["Ingresos", last.lines.revenue],
              ["Ganancia neta", last.lines.netIncome],
              ["Activos", last.lines.totalAssets],
              ["Patrimonio", last.lines.equity],
            ].map(([label, v]) => (
              <div key={label as string} className="rounded-2xl border border-line bg-panel p-5">
                <p className="text-xs text-fg-3">{label as string}</p>
                <p
                  className={`mt-1 text-2xl font-semibold tracking-tight tabular ${typeof v === "object" && v.value < 0 ? "text-alert" : ""}`}
                >
                  {typeof v === "object" ? formatCop(v.value) : "—"}
                </p>
                {typeof v === "object" && (
                  <p className="mt-1 font-mono text-[10px] text-fg-3">radicado {v.filing}</p>
                )}
              </div>
            ))}
          </section>

          <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.2fr]">
            <section className="rounded-3xl border border-line bg-panel p-6">
              <p className="font-mono text-[11px] tracking-[0.2em] text-fg-3 uppercase">Señales</p>
              {health.signals.length === 0 ? (
                <p className="mt-4 text-fg-2">Sin señales destacadas con los datos disponibles.</p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {health.signals.map((s) => (
                    <li key={s.id} className="flex gap-3">
                      <span
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${s.level === "good" ? "bg-good" : s.level === "watch" ? "bg-watch" : "bg-alert"}`}
                      />
                      <div>
                        <p className="font-medium">{s.title}</p>
                        <p className="text-sm text-fg-2">{s.detail}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="rounded-3xl border border-line bg-panel p-6">
              <p className="font-mono text-[11px] tracking-[0.2em] text-fg-3 uppercase">
                Ingresos y ganancia por año
              </p>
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

          <section className="mt-6 overflow-x-auto rounded-3xl border border-line bg-panel p-6">
            <p className="font-mono text-[11px] tracking-[0.2em] text-fg-3 uppercase">
              Ratios, con su fórmula y fuente
            </p>
            <table className="mt-4 w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-line-2 text-left text-fg-3">
                  <th className="py-3 pr-4 font-normal">Ratio</th>
                  {recent.map((f) => (
                    <th key={f.cutoff} className="py-3 pr-4 text-right font-normal">
                      <span className="block text-fg">{f.cutoff.slice(0, 4)}</span>
                      <span className="font-mono text-[10px]">{f.filing}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(Object.keys(RATIOS) as RatioName[]).map((r) => (
                  <tr key={r} className="border-b border-line last:border-0">
                    <td className="py-3 pr-4">
                      <span className="block">{RATIOS[r].label}</span>
                      <span className="text-xs text-fg-3">{RATIOS[r].formula}</span>
                    </td>
                    {recent.map((f) => (
                      <td key={f.cutoff} className="py-3 pr-4 text-right font-mono tabular">
                        {cell(f, r)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-4 text-xs text-fg-3">
              Estados {last.entryPoint}. Cifras reportadas en miles de pesos y mostradas en pesos.
            </p>
          </section>
        </>
      )}

      <div className="mt-6">
        <Analyst
          enabled={Boolean(process.env.GEMINI_API_KEY)}
          intro={`Pregunta lo que quieras sobre ${name}, o compárala con otras empresas.`}
          suggestions={[
            `¿Está sana ${name}? Explícamelo simple.`,
            `¿Le darías crédito a 90 días a ${name}? ¿Qué riesgos ves?`,
            `Compara ${name} con otras empresas de su sector`,
          ]}
        />
      </div>
    </main>
  );
}
