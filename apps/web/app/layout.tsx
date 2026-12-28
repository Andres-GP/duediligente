import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { CommandButton, CommandPalette } from "@/components/command";
import { GithubIcon } from "@/components/icons";
import "./globals.css";

const title = "DueDiligente · Revisa a una empresa antes de hacer negocios con ella";
const description =
  "Riesgo de insolvencia, liquidez, deuda y márgenes de 44.000 empresas colombianas que reportan a Supersociedades. Pregunta en español y recibe cifras con su fuente. Gratis.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title,
  description,
  openGraph: { title, description, type: "website", locale: "es_CO" },
  twitter: { card: "summary_large_image", title, description },
};

export const viewport: Viewport = { themeColor: "#0a0c0b", colorScheme: "dark" };

const REPO = "https://github.com/Andres-GP/duediligente";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-CO" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-dvh overflow-x-clip">
        <header className="sticky top-0 z-30 border-b border-line bg-bg/80 backdrop-blur-md">
          <nav className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-5">
            <Link
              href="/"
              className="flex items-center gap-2.5 font-display text-[17px] font-semibold tracking-tight"
            >
              <Logo />
              DueDiligente
            </Link>
            {/* Native anchors: next/link ignores a second click on the current hash. */}
            <div className="hidden items-center gap-1 text-sm text-ink-2 md:flex">
              <Link className="rounded-lg px-3 py-2 hover:bg-ink/5 hover:text-ink" href="/cartera">
                Revisar cartera
              </Link>
              <Link className="rounded-lg px-3 py-2 hover:bg-ink/5 hover:text-ink" href="/sectores">
                Sectores
              </Link>
              <a className="rounded-lg px-3 py-2 hover:bg-ink/5 hover:text-ink" href="/#preguntas">
                Preguntas
              </a>
            </div>
            <div className="flex items-center gap-2">
              <CommandButton />
              <a
                href={REPO}
                aria-label="Código en GitHub"
                className="hidden h-9 w-9 place-items-center rounded-lg text-ink-2 hover:bg-ink/5 hover:text-ink sm:grid"
              >
                <GithubIcon className="h-4 w-4" />
              </a>
              <a
                href="/#analista"
                className="hidden h-9 items-center rounded-lg bg-brand px-3.5 text-sm font-medium text-bg hover:bg-brand-ink sm:inline-flex"
              >
                Analista
              </a>
            </div>
          </nav>
        </header>
        {children}
        <CommandPalette />
        <footer className="mx-auto mt-28 max-w-6xl px-5 pb-12">
          <div className="flex flex-col gap-6 border-t border-line pt-8 text-sm text-ink-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-ink">
              <Logo />
              <span className="font-display font-semibold">DueDiligente</span>
              <span className="text-ink-3">
                <span className="hidden sm:inline">· </span>Hecho por{" "}
                <a
                  className="text-ink-2 underline underline-offset-4 hover:text-ink"
                  href="https://portafolio-coral-eta.vercel.app"
                  target="_blank"
                  rel="noreferrer"
                >
                  Andrés García
                </a>{" "}
                en Bogotá
              </span>
            </div>
            <div className="flex flex-wrap gap-5">
              <Link className="hover:text-ink" href="/cartera">
                Revisar cartera
              </Link>
              <Link className="hover:text-ink" href="/sectores">
                Sectores
              </Link>
              <Link className="hover:text-ink" href="/metodo">
                Método
              </Link>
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
    <span
      className="relative grid h-7 w-7 place-items-center rounded-lg bg-surface-2 ring-1 ring-line"
      aria-hidden
    >
      <span className="flex items-end gap-[2px]">
        <span className="h-2 w-[3px] rounded-[1px] bg-brand/50" />
        <span className="h-3 w-[3px] rounded-[1px] bg-brand/75" />
        <span className="h-[14px] w-[3px] rounded-[1px] bg-brand" />
      </span>
    </span>
  );
}
