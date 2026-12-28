import {
  division,
  place,
  ratios,
  type BenchmarkName,
  type Filing,
  type Risk,
} from "@duediligente/core";
import { ArrowDown, ArrowUp, Gauge, Scale } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { getBenchmarks } from "@/lib/server/data";

const n1 = (n: number) => n.toLocaleString("es-CO", { maximumFractionDigits: 1 });

function Card({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl bg-surface p-6 shadow-[var(--shadow-card)] ring-1 ring-line sm:p-7">
      <h2 className="flex items-center gap-2.5 text-lg font-semibold tracking-tight">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-bg-2 text-ink-2 [&>svg]:h-4 [&>svg]:w-4">
          {icon}
        </span>
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Six steps, from the safest half to the riskiest 1%. */
export function RiskSteps({ group, groups }: { group: number; groups: number }) {
  const tone = group >= groups - 2 ? "bg-alert" : group >= groups - 4 ? "bg-watch" : "bg-good";
  return (
    <span className="flex gap-1" aria-hidden>
      {Array.from({ length: groups }, (_, i) => (
        <span key={i} className={`h-1.5 grow rounded-full ${i <= group ? tone : "bg-ink-4"}`} />
      ))}
    </span>
  );
}

export function RiskCard({ risk }: { risk: Risk }) {
  const tone =
    risk.group >= risk.groups - 2
      ? "text-alert"
      : risk.group >= risk.groups - 4
        ? "text-watch"
        : "text-good";
  return (
    <Card icon={<Gauge />} title="Riesgo de insolvencia">
      <p className="mt-5 text-[15px] leading-relaxed text-ink-2">
        De cada 100 empresas con cifras parecidas,{" "}
        <strong className={`font-semibold ${tone}`}>{n1(risk.per100)}</strong> entraron en
        insolvencia en los dos años siguientes. El promedio es {n1(risk.average100)}.
      </p>
      <div className="mt-4">
        <RiskSteps group={risk.group} groups={risk.groups} />
        <p className="mt-1.5 flex justify-between text-xs text-ink-3">
          <span>Menos riesgo</span>
          <span>Más riesgo</span>
        </p>
      </div>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        {(
          [
            ["Lo que lo sube", risk.raises, <ArrowUp key="u" className="text-alert" />],
            ["Lo que lo baja", risk.lowers, <ArrowDown key="d" className="text-good" />],
          ] as const
        ).map(([title, list, icon]) => (
          <div key={title}>
            <p className="text-sm text-ink-3">{title}</p>
            {list.length === 0 ? (
              <p className="mt-2 text-sm text-ink-2">Nada que pese mucho.</p>
            ) : (
              <ul className="mt-2 space-y-1.5 text-sm">
                {list.map((d) => (
                  <li
                    key={d.feature}
                    className="flex gap-2 [&>svg]:mt-0.5 [&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0"
                  >
                    {icon}
                    {d.label}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
      <p className="mt-5 border-t border-line pt-4 text-xs leading-relaxed text-ink-3">
        Es estadística sobre empresas parecidas, no un pronóstico de esta. Sale del cierre{" "}
        {risk.year}.{" "}
        <Link href="/metodo" className="underline underline-offset-4 hover:text-ink">
          Cómo lo calculamos y cuánto acierta
        </Link>
      </p>
    </Card>
  );
}

const ROWS: { name: BenchmarkName; label: string; unit: string; better: "high" | "low" | null }[] =
  [
    {
      name: "payableDays",
      label: "Cuentas por pagar, en días de costo",
      unit: " días",
      better: null,
    },
    {
      name: "receivableDays",
      label: "Cuentas por cobrar, en días de venta",
      unit: " días",
      better: "low",
    },
    { name: "currentRatio", label: "Liquidez corriente", unit: "x", better: "high" },
    { name: "debtRatio", label: "Endeudamiento", unit: " %", better: "low" },
    { name: "netMargin", label: "Margen neto", unit: " %", better: "high" },
    { name: "roa", label: "Rentabilidad del activo", unit: " %", better: "high" },
  ];

/** The latest filing against every company in its CIIU division. */
export function SectorCard({ filing, ciiu }: { filing: Filing; ciiu: string | null }) {
  const file = getBenchmarks();
  const code = division(ciiu);
  const stats = code ? file.sectors[code] : undefined;
  const own = new Map(ratios(filing).map((r) => [r.name as string, r.value]));

  const rows = stats ? ROWS.filter((r) => own.has(r.name)) : [];
  if (!stats || rows.length === 0) return null;
  return (
    <Card icon={<Scale />} title="Frente a su sector">
      <table className="mt-5 w-full text-sm">
        <thead>
          <tr className="text-left text-ink-3">
            <th className="pb-2.5 font-normal">Entre {stats.n.toLocaleString("es-CO")} empresas</th>
            <th className="pb-2.5 pl-3 text-right font-normal">Esta</th>
            <th className="pb-2.5 pl-3 text-right font-normal">Lo normal</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line border-t border-line">
          {rows.map((r) => {
            const v = own.get(r.name) ?? 0;
            const at = place(stats, r.name, v);
            const tone =
              at === "middle" || !r.better ? "" : at === r.better ? "text-good" : "text-alert";
            const digits = r.unit === "x" ? 2 : r.unit === " días" ? 0 : 1;
            const show = (n: number) =>
              `${n.toLocaleString("es-CO", { maximumFractionDigits: digits })}${r.unit}`;
            return (
              <tr key={r.name}>
                <td className="py-2.5 pr-2">{r.label}</td>
                <td className={`py-2.5 pl-3 text-right font-mono tabular ${tone}`}>{show(v)}</td>
                <td className="py-2.5 pl-3 text-right font-mono text-ink-2 tabular">
                  {show(stats.q[r.name][1])}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-5 border-t border-line pt-4 text-xs leading-relaxed text-ink-3">
        En color, lo que está entre el 25 % mejor o peor de su sector. Las cuentas por pagar
        incluyen deudas con socios y empresas del mismo grupo, así que no son el plazo en que paga.
        Si eres pyme y le vendes, la ley le da máximo 45 días para pagarte (60 en salud).{" "}
        <Link href="/sectores" className="underline underline-offset-4 hover:text-ink">
          Ver todos los sectores
        </Link>
      </p>
    </Card>
  );
}
