import { runAgent, Tracer } from "@duediligente/ai";
import { NextResponse } from "next/server";
import { getData, getLlm, traceInfo } from "@/lib/server/data";
import { observe, observing } from "@/lib/server/observe";
import { RateLimiter, clientKey } from "@/lib/server/rate-limit";
import { AskRequest, type AskResponse } from "@/lib/types";

export const maxDuration = 60;

const limiter = new RateLimiter(20, 60 * 60 * 1000);

function fail(status: number, error: string, headers?: HeadersInit) {
  return NextResponse.json({ error }, { status, ...(headers ? { headers } : {}) });
}

/**
 * The analyst: a tool-using agent over the company index and live filings.
 * The response says which tools ran, which filings were cited, and whether
 * every number in the answer came from a tool.
 */
export async function POST(request: Request) {
  const llm = getLlm();
  if (!llm) return fail(503, "El analista no está configurado en este servidor.");
  const wait = limiter.hit(clientKey(request.headers));
  if (wait > 0)
    return fail(429, `Demasiadas preguntas. Intenta en ${String(wait)} s.`, {
      "Retry-After": String(wait),
    });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, "El cuerpo no es JSON válido.");
  }
  const parsed = AskRequest.safeParse(body);
  if (!parsed.success) return fail(400, "Pregunta inválida.");

  const tracer = new Tracer(undefined, undefined, { capture: observing });
  const startedAt = Date.now();
  try {
    const r = await runAgent(tracer.wrap(llm, "ask"), getData(), parsed.data.question, {
      history: parsed.data.history,
      maxSteps: 8,
    });
    const companies = new Map<string, string>();
    for (const s of r.steps) {
      const out = s.output as {
        nit?: unknown;
        name?: unknown;
        companies?: { nit?: unknown; name?: unknown }[];
      };
      const add = (nit: unknown, name: unknown) => {
        if (typeof nit === "string" && typeof name === "string") companies.set(nit, name);
      };
      if (s.tool === "company_report") add(out.nit, out.name);
      for (const c of out.companies ?? []) add(c.nit, c.name);
    }
    observe({
      name: "duediligente.ask",
      spans: tracer.spans,
      steps: r.steps,
      startedAt,
      input: { question: parsed.data.question, turns: parsed.data.history.length },
      output: r.answer,
      metadata: {
        grounded: r.grounded,
        ungrounded: [...r.ungrounded, ...r.badCitations].length,
        steps: r.steps.length,
      },
      scores: [{ name: "grounded", value: r.grounded ? 1 : 0 }],
    });
    return NextResponse.json<AskResponse>({
      answer: r.answer,
      steps: r.steps.map((s) => ({ tool: s.tool, args: s.args })),
      citations: r.citations,
      grounded: r.grounded,
      ungrounded: [...r.ungrounded, ...r.badCitations],
      companies: [...companies].map(([nit, name]) => ({ nit, name })),
      trace: traceInfo(llm, tracer),
    });
  } catch (error) {
    observe({
      name: "duediligente.ask",
      spans: tracer.spans,
      startedAt,
      input: { question: parsed.data.question },
      tags: ["error"],
    });
    console.error("ask failed", error instanceof Error ? error.message : error);
    return fail(502, "El modelo o datos.gov.co no respondieron. Intenta de nuevo en un minuto.");
  }
}
