import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-5 pt-32 text-center">
      <p className="font-mono text-xs text-fg-3">404</p>
      <h1 className="mt-3 text-3xl font-semibold">No encontramos esa empresa</h1>
      <p className="mt-3 text-fg-2">
        Puede que no reporte a Supersociedades, o que el NIT tenga un dígito de más.
      </p>
      <Link
        href="/"
        className="mt-6 inline-block rounded-full bg-good px-5 py-2.5 text-sm font-medium text-bg"
      >
        Buscar otra
      </Link>
    </main>
  );
}
