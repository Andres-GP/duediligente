import {
  BadgeCheck,
  ChevronDown,
  Handshake,
  MessageSquareText,
  Scale,
  Sigma,
  Truck,
  TriangleAlert,
} from "lucide-react";
import Link from "next/link";
import { Analyst } from "@/components/analyst";
import { Explorer } from "@/components/explorer";
import { getData } from "@/lib/server/data";

export const revalidate = 86400;

const FEATURES = [
  {
    icon: <TriangleAlert />,
    title: "Riesgo probado con casos reales",
    body: "Cuántas empresas con cifras parecidas entraron en insolvencia, y qué lo sube o lo baja. Si ya está en un proceso, te lo decimos primero.",
  },
  {
    icon: <Sigma />,
    title: "Comparada con su sector",
    body: "14 indicadores con su fórmula, y al lado lo normal en las empresas que hacen lo mismo. Los calcula código, no la IA.",
  },
  {
    icon: <MessageSquareText />,
    title: "Un analista que cita",
    body: "Pregúntale si le darías crédito o pídele comparar. Cada cifra que escribe se verifica contra los datos antes de mostrártela.",
  },
];

const USES = [
  {
    icon: <Handshake />,
    title: "Antes de dar crédito",
    body: "¿Ese cliente que pide 90 días tiene cómo pagar? Mira su liquidez y si viene perdiendo plata.",
  },
  {
    icon: <Truck />,
    title: "Antes de elegir proveedor",
    body: "Un proveedor en problemas te deja colgado. Revisa su patrimonio y su deuda antes de firmar.",
  },
  {
    icon: <Scale />,
    title: "Para conocer tu mercado",
    body: "Compara márgenes y crecimiento con empresas de tu sector y tu ciudad, con datos oficiales.",
  },
];

const FAQ = [
  {
    q: "¿De dónde salen los datos?",
    a: "De los estados financieros que las sociedades reportan cada año a la Superintendencia de Sociedades y que el Estado publica en datos.gov.co. Los leemos en vivo y el índice de empresas se actualiza cada mes.",
  },
  {
    q: "¿Por qué no aparece una empresa?",
    a: "Solo están las sociedades vigiladas por Supersociedades. Bancos y aseguradoras reportan a la Superintendencia Financiera, y muchas empresas pequeñas no están obligadas a reportar.",
  },
  {
    q: "¿Qué tan bueno es el riesgo de insolvencia?",
    a: "Lo probamos con tres años que el modelo no había visto y 1.328 insolvencias reales. El 10 % que marcó con más riesgo concentró la mitad de los casos. Habla de empresas parecidas, no adivina el futuro de una. En la página de método están la prueba completa y sus límites.",
  },
  {
    q: "¿Qué tan confiable es la IA?",
    a: "Los números no los calcula la IA: salen de código con fórmulas fijas. El analista solo redacta, y un verificador revisa que cada cifra y cada radicado de su respuesta exista en los datos. Si no cuadra, te lo marcamos.",
  },
  {
    q: "¿Cuánto cuesta?",
    a: "Nada. Corre sobre datos abiertos y servicios gratuitos, y el código es abierto.",
  },
];

export default function Home() {
  const index = getData().index;
  const counts: Record<string, number> = {};
  for (const c of index.companies) {
    const s = c.ciiu.slice(0, 1);
    if (s) counts[s] = (counts[s] ?? 0) + 1;
  }
  return (
    <main>
      <Explorer counts={counts} total={index.companies.length} />

      <section id="ficha" className="mx-auto max-w-6xl scroll-mt-20 px-5 pt-28">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-brand">Qué incluye cada ficha</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-balance sm:text-[42px] sm:leading-[1.08]">
            Lo que un analista te diría, en dos minutos y con la fuente.
          </h2>
        </div>
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {FEATURES.map((f) => (
            <div
              key={f.title}
              className="rounded-2xl bg-surface p-7 shadow-[var(--shadow-card)] ring-1 ring-line"
            >
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-soft text-brand [&>svg]:h-5 [&>svg]:w-5">
                {f.icon}
              </span>
              <h3 className="mt-5 text-xl font-semibold tracking-tight">{f.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pt-24">
        <div className="grid gap-10 relative overflow-hidden rounded-2xl bg-surface p-8 ring-1 ring-line sm:p-12 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <p className="text-sm font-medium text-lime">Para quién es</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-balance sm:text-4xl">
              Para cuando no hay presupuesto para un reporte de crédito.
            </h2>
            <p className="mt-4 text-ink-2">
              Un reporte de una sola empresa puede costar más que la venta. Esto es gratis y sale de
              los mismos datos oficiales.
            </p>
          </div>
          <ul className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            {USES.map((u) => (
              <li key={u.title} className="rounded-2xl bg-bg-2 p-5 ring-1 ring-line">
                <span className="text-lime [&>svg]:h-5 [&>svg]:w-5">{u.icon}</span>
                <p className="mt-3 font-medium">{u.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-ink-2">{u.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pt-24">
        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-brand-soft p-8 ring-1 ring-brand/20 sm:p-12 lg:flex-row lg:items-center">
          <div>
            <h2 className="text-3xl font-semibold tracking-[-0.03em] text-balance">
              Revisa a todos tus clientes de una vez
            </h2>
            <p className="mt-3 max-w-xl text-ink-2">
              Pega hasta 50 NIT y mira quién está en insolvencia y quién tiene riesgo alto.
            </p>
          </div>
          <Link
            href="/cartera"
            className="inline-flex h-11 shrink-0 items-center rounded-lg bg-brand px-5 font-medium text-bg hover:bg-brand-ink"
          >
            Revisar mi cartera
          </Link>
        </div>
      </section>

      <section id="analista" className="mx-auto max-w-3xl scroll-mt-20 px-5 pt-28">
        <div className="mb-8 text-center">
          <p className="text-sm font-medium text-brand">Analista con IA</p>
          <h2 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-balance sm:text-[42px] sm:leading-[1.08]">
            Pregunta como le preguntarías a tu contador.
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-lg text-ink-2">
            Busca, lee los estados financieros y compara por ti. Y te muestra de dónde sale cada
            número.
          </p>
        </div>
        <Analyst
          enabled={Boolean(process.env.GEMINI_API_KEY)}
          suggestions={[
            "¿Está sana Bavaria?",
            "Compara la liquidez de 3 empresas de logística en Antioquia",
            "¿Cómo le fue a Bavaria frente al año anterior?",
          ]}
        />
        <p className="mt-4 flex items-center justify-center gap-1.5 text-sm text-ink-3">
          <BadgeCheck className="h-4 w-4 text-good" />
          Cada cifra y cada radicado se verifican contra los datos
        </p>
      </section>

      <section id="preguntas" className="mx-auto max-w-3xl scroll-mt-20 px-5 pt-28">
        <h2 className="text-center text-3xl font-semibold tracking-[-0.03em]">
          Preguntas frecuentes
        </h2>
        <div className="mt-10 divide-y divide-line rounded-2xl bg-surface shadow-[var(--shadow-card)] ring-1 ring-line">
          {FAQ.map((f) => (
            <details key={f.q} className="group px-6 py-1">
              <summary className="flex cursor-pointer items-center justify-between gap-4 py-4 font-medium select-none">
                {f.q}
                <ChevronDown className="h-4 w-4 shrink-0 text-ink-3 transition group-open:rotate-180" />
              </summary>
              <p className="pb-5 text-[15px] leading-relaxed text-ink-2">{f.a}</p>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}
