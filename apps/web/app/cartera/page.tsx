import type { Metadata } from "next";
import { Portfolio } from "@/components/portfolio";

export const metadata: Metadata = {
  title: "Revisa tu cartera · DueDiligente",
  description:
    "Pega los NIT de tus clientes y mira cuáles están en insolvencia y cuáles se parecen a las que entraron en una. Gratis.",
};

export default function PortfolioPage() {
  return (
    <main className="mx-auto max-w-4xl px-5 pt-14">
      <h1 className="text-4xl font-semibold tracking-[-0.03em] text-balance sm:text-5xl">
        ¿Cuál de tus clientes te puede dejar de pagar?
      </h1>
      <p className="mt-4 max-w-2xl text-lg text-ink-2">
        Revisa toda tu cartera de una vez: quién está en insolvencia y quién tiene cifras parecidas
        a las que terminaron en una.
      </p>
      <Portfolio />
    </main>
  );
}
