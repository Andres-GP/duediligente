import { cityName } from "@duediligente/core";
import { NextResponse } from "next/server";
import { getData } from "@/lib/server/data";
import { RateLimiter, clientKey } from "@/lib/server/rate-limit";
import { LIMITS, type SearchItem, type SearchResponse } from "@/lib/types";

const limiter = new RateLimiter(60, 60 * 1000);

function why(h: {
  why: { nit?: true; name?: string; terms?: readonly string[]; sector?: { label: string } };
}): string {
  if (h.why.nit) return "NIT";
  if (h.why.name === "exact") return "nombre exacto";
  if (h.why.name === "prefix") return "nombre";
  if (h.why.sector && h.why.terms?.length) return `nombre y sector`;
  if (h.why.sector) return `sector: ${h.why.sector.label}`;
  if (h.why.terms?.length) return `palabras: ${h.why.terms.join(", ")}`;
  return "ubicación";
}

/** Hybrid company search. Lexical always; semantic when an embedding key is configured. */
export async function GET(request: Request) {
  const wait = limiter.hit(clientKey(request.headers));
  if (wait > 0)
    return NextResponse.json(
      { error: "Demasiadas búsquedas, espera un momento." },
      { status: 429, headers: { "Retry-After": String(wait) } },
    );
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, LIMITS.query);
  if (q.length < 2)
    return NextResponse.json({ error: "Escribe al menos dos letras." }, { status: 400 });

  const result = await getData().search(q, { limit: 8 });
  const items: SearchItem[] = result.hits.map((h) => ({
    nit: h.company.nit,
    name: h.company.name,
    city: cityName(h.company.city, h.company.department).toUpperCase(),
    department: h.company.department,
    sector: h.company.sector,
    section: h.company.ciiu.slice(0, 1),
    status: h.company.status,
    lastYear: h.company.lastYear,
    why: why(h),
  }));
  return NextResponse.json<SearchResponse>(
    { query: q, mode: result.mode, filters: result.filters, items },
    { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } },
  );
}
