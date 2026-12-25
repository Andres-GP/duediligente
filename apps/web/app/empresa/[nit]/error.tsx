"use client";

/** The page reads datos.gov.co live, and that service goes down now and then. */
export default function CompanyError({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto max-w-xl px-5 pt-24 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">No pudimos leer los datos</h1>
      <p className="mt-3 text-ink-2">
        Los estados financieros vienen en vivo de datos.gov.co y ahora no responde. Intenta otra vez
        en un minuto.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-8 inline-flex h-11 items-center rounded-lg bg-brand px-5 font-medium text-bg hover:bg-brand-ink"
      >
        Reintentar
      </button>
    </main>
  );
}
