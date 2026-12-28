import { insolvencyRate } from "@duediligente/core";
import type { Metadata } from "next";
import Link from "next/link";
import { getBenchmarks, getInsolvencies } from "@/lib/server/data";
import { DIVISIONS, MONTHS } from "@/lib/divisions";

export const metadata: Metadata = {
  title: "Qué sectores tienen más insolvencias en Colombia · DueDiligente",
  description:
    "Insolvencias por sector en los últimos 24 meses, deuda y márgenes, con datos de Supersociedades.",
};

const n1 = (n: number) => n.toLocaleString("es-CO", { maximumFractionDigits: 1 });

export default function SectorsPage() {
  const { sectors, year } = getBenchmarks();
  const [y = "", m = ""] = getInsolvencies().asOf.split("-");
  const rows = Object.entries(sectors)
    // Under 100 companies one case moves the rate by ten points.
    .filter(([, s]) => s.active >= 100)
    .map(([code, s]) => ({ code, s, rate: insolvencyRate(s) }))
    .sort((a, b) => b.rate - a.rate);
  const top = rows[0]?.rate ?? 1;
  const all = rows.reduce((t, r) => t + r.s.insolvent24m, 0);
  const base = rows.reduce((t, r) => t + r.s.active, 0);
  return (
    <main className="mx-auto max-w-5xl px-5 pt-14">
      <h1 className="text-4xl font-semibold tracking-[-0.03em] text-balance sm:text-5xl">
        Qué sectores tienen más insolvencias
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-ink-2">
        De cada 1.000 empresas activas, cuántas entraron en insolvencia en los últimos 24 meses. En
        promedio fueron {n1((all / base) * 1000)}.
      </p>
      <div className="mt-10 overflow-x-auto rounded-2xl bg-surface p-6 shadow-[var(--shadow-card)] ring-1 ring-line sm:p-7">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="text-left text-ink-3">
              <th className="pb-3 font-normal">Sector</th>
              <th className="w-56 pb-3 pl-4 font-normal">Insolvencias por 1.000</th>
              <th className="pb-3 pl-4 text-right font-normal">Empresas</th>
              <th className="pb-3 pl-4 text-right font-normal">Endeudamiento</th>
              <th className="pb-3 pl-4 text-right font-normal">Margen neto</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line border-t border-line">
            {rows.map(({ code, s, rate }) => (
              <tr key={code}>
                <td className="py-3 pr-4 font-medium">{DIVISIONS[code] ?? code}</td>
                <td className="py-3 pl-4">
                  <span className="flex items-center gap-3">
                    <span className="h-1.5 grow overflow-hidden rounded-full bg-ink-4">
                      <span
                        className="block h-full rounded-full bg-alert"
                        style={{ width: `${String((rate / top) * 100)}%` }}
                      />
                    </span>
                    <span className="w-9 text-right font-mono tabular">{n1(rate)}</span>
                  </span>
                </td>
                <td className="py-3 pl-4 text-right font-mono text-ink-2 tabular">
                  {s.active.toLocaleString("es-CO")}
                </td>
                <td className="py-3 pl-4 text-right font-mono text-ink-2 tabular">
                  {n1(Math.round(s.q.debtRatio[1]))} %
                </td>
                <td className="py-3 pl-4 text-right font-mono text-ink-2 tabular">
                  {n1(s.q.netMargin[1])} %
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-5 max-w-3xl text-sm leading-relaxed text-ink-3">
        Solo empresas que reportan a Supersociedades y sectores con 100 o más. Insolvencias hasta{" "}
        {MONTHS[Number(m) - 1]} de {y}; endeudamiento y margen son la mediana de los cierres de{" "}
        {year}.{" "}
        <Link href="/metodo" className="underline underline-offset-4 hover:text-ink">
          Cómo lo calculamos
        </Link>
      </p>
    </main>
  );
}
