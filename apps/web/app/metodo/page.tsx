import type { Metadata } from "next";
import Link from "next/link";
import report from "@/lib/risk-report.json";

export const metadata: Metadata = {
  title: "Cómo medimos el riesgo y cuánto acierta · DueDiligente",
  description:
    "La prueba del modelo de insolvencia de DueDiligente: tres años que no había visto y 1.328 casos reales.",
};

const n = (x: number, d = 0) => x.toLocaleString("es-CO", { maximumFractionDigits: d });
const GROUP = [
  "La mitad con menos riesgo",
  "El 30 % siguiente",
  "El 10 % siguiente",
  "El 5 % siguiente",
  "El 4 % siguiente",
  "El 1 % con más riesgo",
];

export default function MethodPage() {
  const { groups, metrics } = report;
  const cases = groups.reduce((t, g) => t + g.cases, 0);
  const companies = groups.reduce((t, g) => t + g.companies, 0);
  const top = groups.at(-1)?.rate ?? 1;
  return (
    <main className="mx-auto max-w-3xl px-5 pt-14">
      <h1 className="text-4xl font-semibold tracking-[-0.03em] text-balance sm:text-5xl">
        Cómo medimos el riesgo y cuánto acierta
      </h1>
      <div className="mt-6 space-y-4 text-[17px] leading-relaxed text-ink-2">
        <p>
          Supersociedades publica dos cosas: los balances de las empresas y la lista de las que
          entran en insolvencia. Las cruzamos y miramos cómo eran las cifras de las insolventes
          antes de serlo.
        </p>
        <p>
          Con eso, el modelo compara cada empresa con las que tenían cifras parecidas. Usa deuda,
          efectivo, ganancias, ventas, impuestos por pagar, inventario y días de cobro, entre otros.
          No usa la ciudad, los socios ni noticias.
        </p>
      </div>

      <h2 className="mt-14 text-2xl font-semibold tracking-tight">La prueba</h2>
      <p className="mt-3 leading-relaxed text-ink-2">
        Aprendió con años viejos y lo examinamos con años posteriores que no había visto. Fueron{" "}
        {n(companies)} balances de tres años y {n(cases)} insolvencias reales. El 10 % que marcó con
        más riesgo concentró el {n(metrics.top10 * 100)} % de los casos.
      </p>
      <div className="mt-6 overflow-x-auto rounded-2xl bg-surface p-6 shadow-[var(--shadow-card)] ring-1 ring-line">
        <table className="w-full min-w-[460px] text-sm">
          <thead>
            <tr className="text-left text-ink-3">
              <th className="pb-3 font-normal">Grupo de riesgo</th>
              <th className="w-52 pb-3 pl-4 font-normal">Insolventes en 2 años, de cada 100</th>
              <th className="pb-3 pl-4 text-right font-normal">Casos</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line border-t border-line">
            {groups.map((g, i) => (
              <tr key={GROUP[i]}>
                <td className="py-3 pr-4">{GROUP[i]}</td>
                <td className="py-3 pl-4">
                  <span className="flex items-center gap-3">
                    <span className="h-1.5 grow overflow-hidden rounded-full bg-ink-4">
                      <span
                        className="block h-full rounded-full bg-alert"
                        style={{ width: `${String((g.rate / top) * 100)}%` }}
                      />
                    </span>
                    <span className="w-10 text-right font-mono tabular">{n(g.rate * 100, 1)}</span>
                  </span>
                </td>
                <td className="py-3 pl-4 text-right font-mono text-ink-2 tabular">{g.cases}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-5 leading-relaxed text-ink-2">
        Si tomas una empresa que entró en insolvencia y una que no, el modelo le pone más riesgo a
        la primera {n(metrics.auc * 100)} de cada 100 veces. La fórmula clásica de Altman (Z″), con
        los mismos datos, acierta {n(metrics.altman * 100)}.
      </p>

      <h2 className="mt-14 text-2xl font-semibold tracking-tight">Lo que no puede hacer</h2>
      <ul className="mt-4 list-disc space-y-2.5 pl-5 leading-relaxed text-ink-2 marker:text-ink-3">
        <li>
          Adivinar qué va a pasar con una empresa. Incluso en el grupo de más riesgo, 4 de cada 5 no
          entraron en insolvencia en ese plazo.
        </li>
        <li>
          Ver lo que pasó después del último balance. Los cierres se publican varios meses después
          de terminar el año.
        </li>
        <li>
          Contar las que cierran sin pasar por un juez. Solo cuenta la insolvencia ante
          Supersociedades, y pueden faltar procesos que terminaron antes de 2019.
        </li>
        <li>Corregir un balance mal reportado. Si las cifras están mal, el resultado también.</li>
      </ul>
      <p className="mt-6 leading-relaxed text-ink-2">
        No es una calificación de crédito. ¿Es tu empresa y ves un error? Los datos salen de lo que
        reportaste a Supersociedades;{" "}
        <a
          href="https://github.com/Andres-GP/duediligente/issues/new"
          className="underline underline-offset-4 hover:text-ink"
        >
          cuéntanos aquí
        </a>{" "}
        si los leímos mal.
      </p>
      <p className="mt-10">
        <Link href="/cartera" className="text-brand underline-offset-4 hover:underline">
          Revisar mi cartera
        </Link>
      </p>
    </main>
  );
}
