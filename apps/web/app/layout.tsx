import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { Metadata, Viewport } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { GithubIcon } from "@/components/icons";
import "./globals.css";

const display = Schibsted_Grotesk({
  subsets: ["latin"],
  variable: "--font-schibsted",
  display: "swap",
});

const title = "DueDiligente · Revisa a una empresa antes de hacer negocios con ella";
const description =
  "Liquidez, deuda, márgenes y señales de riesgo de 44.000 empresas colombianas que reportan a Supersociedades. Pregunta en español y recibe cifras con su fuente. Gratis.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title,
  description,
  openGraph: { title, description, type: "website", locale: "es_CO" },
  twitter: { card: "summary_large_image", title, description },
};

export const viewport: Viewport = { themeColor: "#fafaf7" };

const REPO = "https://github.com/Andres-GP/duediligente";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="es-CO"
      className={`${GeistSans.variable} ${GeistMono.variable} ${display.variable}`}
    >
      <body className="min-h-dvh overflow-x-clip">
        <header className="sticky top-0 z-30 border-b border-line bg-bg/80 backdrop-blur-md">
          <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
            <Link
              href="/"
              className="flex items-center gap-2.5 font-display text-[17px] font-semibold tracking-tight"
            >
              <Logo />
              DueDiligente
            </Link>
            <div className="hidden items-center gap-1 text-sm text-ink-2 md:flex">
              <Link className="rounded-lg px-3 py-2 hover:bg-ink/5 hover:text-ink" href="/#buscar">
                Buscar
              </Link>
              <Link className="rounded-lg px-3 py-2 hover:bg-ink/5 hover:text-ink" href="/#ficha">
                Qué incluye
              </Link>
              <Link
                className="rounded-lg px-3 py-2 hover:bg-ink/5 hover:text-ink"
                href="/#preguntas"
              >
                Preguntas
              </Link>
            </div>
            <div className="flex items-center gap-2">
              <a
                href={REPO}
                className="hidden h-9 items-center gap-1.5 rounded-lg px-3 text-sm text-ink-2 hover:bg-ink/5 hover:text-ink sm:flex"
              >
                <GithubIcon className="h-4 w-4" /> Código
              </a>
              <Link
                href="/#analista"
                className="inline-flex h-9 items-center rounded-lg bg-brand px-3.5 text-sm font-medium text-white hover:bg-brand-ink"
              >
                Preguntar al analista
              </Link>
            </div>
          </nav>
        </header>
        {children}
        <footer className="mx-auto mt-28 max-w-6xl px-5 pb-12">
          <div className="flex flex-col gap-6 border-t border-line pt-8 text-sm text-ink-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5 text-ink">
              <Logo />
              <span className="font-display font-semibold">DueDiligente</span>
            </div>
            <div className="flex flex-wrap gap-5">
              <a
                className="hover:text-ink"
                href="https://www.datos.gov.co/"
                target="_blank"
                rel="noreferrer"
              >
                Datos: Supersociedades en datos.gov.co
              </a>
              <a className="hover:text-ink" href={REPO}>
                Código abierto, MIT
              </a>
            </div>
          </div>
          <p className="mt-4 max-w-2xl text-xs text-ink-3">
            Información de estados financieros públicos. No es una calificación de crédito ni
            asesoría financiera. No estamos afiliados a la Superintendencia de Sociedades.
          </p>
        </footer>
      </body>
    </html>
  );
}

function Logo() {
  return (
    <span className="relative grid h-7 w-7 place-items-center rounded-lg bg-brand" aria-hidden>
      <span className="flex items-end gap-[2px]">
        <span className="h-2 w-[3px] rounded-[1px] bg-white/70" />
        <span className="h-3 w-[3px] rounded-[1px] bg-white/85" />
        <span className="h-[14px] w-[3px] rounded-[1px] bg-lime" />
      </span>
    </span>
  );
}
