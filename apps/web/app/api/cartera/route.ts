import { assess } from "@duediligente/core";
import { NextResponse } from "next/server";
import { z } from "zod";
import { MAX_COMPANIES, type PortfolioResponse, type PortfolioRow } from "@/lib/portfolio";
import { getData, getInsolvencies } from "@/lib/server/data";
import { RateLimiter, clientKey } from "@/lib/server/rate-limit";

export const maxDuration = 60;

const limiter = new RateLimiter(10, 5 * 60 * 1000);
const Body = z.object({
  nits: z
    .array(z.string().regex(/^\d{6,12}$/))
    .min(1)
    .max(MAX_COMPANIES),
});

/** Checks a client list in one round of queries. Nothing about the list is stored or logged. */
export async function POST(request: Request) {
  const wait = limiter.hit(clientKey(request.headers));
  if (wait > 0)
    return NextResponse.json(
      { error: "Demasiadas revisiones seguidas. Espera unos minutos." },
      { status: 429, headers: { "Retry-After": String(wait) } },
    );
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success)
    return NextResponse.json(
      { error: `Manda entre 1 y ${String(MAX_COMPANIES)} NIT.` },
      { status: 400 },
    );
  const data = getData();
  const nits = [...new Set(body.data.nits)];
  let filings;
  try {
    filings = await data.source.filingsOf(nits);
  } catch {
    return NextResponse.json(
      { error: "datos.gov.co no respondió. Intenta otra vez en un minuto." },
      { status: 502 },
    );
  }
  const rows = nits.map((nit): PortfolioRow => {
    const all = filings.get(nit) ?? [];
    const last = all[0];
    const insolvency = data.insolvency(nit);
    const risk = data.risk(all);
    const health = assess(all, null, { insolvency, risk });
    return {
      nit,
      name: data.index.byNit(nit)?.name ?? null,
      level: last || insolvency?.current ? health.level : null,
      insolvency: insolvency && { kind: insolvency.kind, current: insolvency.current },
      group: risk?.group ?? null,
      groups: risk?.groups ?? 6,
      per100: risk?.per100 ?? null,

      year: last ? Number(last.cutoff.slice(0, 4)) : null,
      notes: [...health.signals]
        .filter((s) => s.level !== "good" && s.id !== "insolvency" && s.id !== "risk")
        .sort((a, b) => a.level.localeCompare(b.level))
        .map((s) => s.title)
        .slice(0, 3),
    };
  });
  return NextResponse.json<PortfolioResponse>(
    { rows, asOf: getInsolvencies().asOf },
    { headers: { "Cache-Control": "no-store" } },
  );
}
