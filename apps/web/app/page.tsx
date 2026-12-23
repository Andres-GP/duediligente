import { Analyst } from "@/components/analyst";
import { Explorer } from "@/components/explorer";
import { getData } from "@/lib/server/data";

export const revalidate = 86400;

const HOW = [
  [
    "Busca",
    "Por nombre, NIT o sector en palabras normales. La búsqueda mezcla coincidencia de palabras con significado (embeddings), y entiende ciudades.",
  ],
  [
    "Lee",
    "Los estados financieros salen en vivo de datos.gov.co. Los ratios los calcula código, con la fórmula a la vista.",
  ],
  [
    "Pregunta",
    "Un agente con herramientas responde y cita el radicado de cada cifra. Un verificador rechaza números o radicados que no salieron de los datos.",
  ],
] as const;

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
      <div className="mx-auto mt-28 max-w-3xl px-5">
        <Analyst
          enabled={Boolean(process.env.GEMINI_API_KEY)}
          suggestions={[
            "¿Está sana Bavaria?",
            "Compara la liquidez de 3 empresas de logística en Antioquia",
            "¿Cómo le fue a Bavaria frente al año anterior?",
          ]}
        />
      </div>
      <section className="mx-auto mt-24 grid max-w-6xl gap-4 px-5 sm:grid-cols-3">
        {HOW.map(([title, body], i) => (
          <div key={title} className="rounded-2xl border border-line p-6">
            <p className="font-mono text-xs text-good">0{i + 1}</p>
            <p className="mt-3 text-lg font-medium">{title}</p>
            <p className="mt-2 text-sm text-fg-2">{body}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
