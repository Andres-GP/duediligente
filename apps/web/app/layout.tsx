import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "./globals.css";

const title = "DueDiligente · ¿Esa empresa colombiana está sana?";
const description =
  "Liquidez, deuda, márgenes y señales de riesgo de 44.000 empresas que reportan a Supersociedades. Pregunta en lenguaje natural y recibe cifras citadas al radicado. Gratis y de código abierto.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title,
  description,
  openGraph: { title, description, type: "website", locale: "es_CO" },
  twitter: { card: "summary_large_image", title, description },
};

export const viewport: Viewport = { themeColor: "#0b100e" };

const REPO = "https://github.com/Andres-GP/duediligente";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-CO" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-dvh overflow-x-clip">
        <header className="relative z-10">
          <nav className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
            <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
              <span className="grid h-6 w-6 place-items-center rounded-md bg-good font-mono text-xs text-bg">
                D
              </span>
              duediligente
            </Link>
            <a href={REPO} className="text-sm text-fg-2 hover:text-fg">
              Código abierto ↗
            </a>
          </nav>
        </header>
        {children}
        <footer className="mx-auto mt-24 flex max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-6 text-xs text-fg-3">
          <p>
            Datos: Superintendencia de Sociedades, datos.gov.co. Información pública, no asesoría
            financiera ni calificación de crédito.
          </p>
          <a href={REPO} className="hover:text-fg">
            MIT · github.com/Andres-GP/duediligente
          </a>
        </footer>
      </body>
    </html>
  );
}
