import { SearchX } from "lucide-react";
import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-5 pt-28 text-center">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-soft text-brand">
        <SearchX className="h-6 w-6" />
      </span>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight">No encontramos esa empresa</h1>
      <p className="mt-3 text-ink-2">
        Puede que no reporte a Supersociedades, o que al NIT le sobre el dígito de verificación.
      </p>
      <Link
        href="/#buscar"
        className="mt-8 inline-flex h-11 items-center rounded-xl bg-brand px-5 text-sm font-medium text-white hover:bg-brand-ink"
      >
        Buscar otra
      </Link>
    </main>
  );
}
