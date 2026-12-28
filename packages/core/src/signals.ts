import type { Filing, Profile } from "./filings.js";
import { PROCEEDINGS, type InsolvencyCase } from "./insolvency.js";
import { consecutive, growth, ratios } from "./ratios.js";
import type { Risk } from "./risk.js";

/**
 * Plain risk signals with fixed, documented thresholds. They describe the
 * filings; they are not a credit score.
 */

export type Level = "alert" | "watch" | "good";

export interface Signal {
  readonly id: string;
  readonly level: Level;
  readonly title: string;
  readonly detail: string;
  readonly filing: string;
  readonly cutoff: string;
}

export interface Health {
  readonly signals: readonly Signal[];
  readonly level: Level;
}

function pct(n: number): string {
  return `${n.toLocaleString("es-CO", { maximumFractionDigits: 1 })} %`;
}

function times(n: number): string {
  return n.toLocaleString("es-CO", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
}

function times1(n: number): string {
  return n.toLocaleString("es-CO", { maximumFractionDigits: 1 });
}

export interface Evidence {
  readonly insolvency?: InsolvencyCase | null;
  readonly risk?: Risk | null;
}

export function assess(
  filings: readonly Filing[],
  profile: Profile | null,
  { insolvency, risk }: Evidence = {},
): Health {
  const last = filings[0];
  const signals: Signal[] = [];
  if (insolvency?.current)
    signals.push({
      id: "insolvency",
      level: "alert",
      ...PROCEEDINGS[insolvency.kind],
      filing: last?.filing ?? "",
      cutoff: last?.cutoff ?? "",
    });
  if (!last) return { signals, level: signals.length > 0 ? "alert" : "watch" };
  // The two riskiest groups: the top 5% and the top 1%.
  if (risk && !insolvency?.current && risk.group >= risk.groups - 2)
    signals.push({
      id: "risk",
      level: risk.group === risk.groups - 1 ? "alert" : "watch",
      title: "Cifras parecidas a las de empresas que entraron en insolvencia",
      detail: `De cada 100 empresas con cifras así, ${times1(risk.per100)} entraron en insolvencia en los dos años siguientes.`,
      filing: last.filing,
      cutoff: last.cutoff,
    });
  // "Two years in a row" needs filings for consecutive years.
  const prev = consecutive(last, filings[1]) ? filings[1] : undefined;
  const prev2 = prev && consecutive(prev, filings[2]) ? filings[2] : undefined;
  const at = (f: Filing) => ({ filing: f.filing, cutoff: f.cutoff });
  const r = new Map(ratios(last).map((x) => [x.name, x.value]));
  const equity = last.lines.equity?.value;

  if (equity !== undefined && equity < 0)
    signals.push({
      id: "negative-equity",
      level: "alert",
      title: "Patrimonio negativo",
      detail: "Debe más de lo que tiene: los pasivos superan los activos.",
      ...at(last),
    });

  const cr = r.get("currentRatio");
  if (cr !== undefined) {
    if (cr < 1)
      signals.push({
        id: "low-liquidity",
        level: cr < 0.7 ? "alert" : "watch",
        title: "Liquidez corriente menor a 1",
        detail: `Por cada peso que debe a corto plazo tiene ${times(cr)} en activos corrientes.`,
        ...at(last),
      });
    else if (cr >= 1.5)
      signals.push({
        id: "liquidity-ok",
        level: "good",
        title: "Buena liquidez",
        detail: `Cubre ${times(cr)} veces sus deudas de corto plazo.`,
        ...at(last),
      });
  }

  const debt = r.get("debtRatio");
  if (debt !== undefined && debt > 80)
    signals.push({
      id: "high-debt",
      level: "watch",
      title: "Endeudamiento alto",
      detail: `El ${pct(debt)} de sus activos está financiado con deuda.`,
      ...at(last),
    });

  const lossNow = (last.lines.netIncome?.value ?? 0) < 0;
  const lossBefore = prev ? (prev.lines.netIncome?.value ?? 0) < 0 : false;
  if (lossNow && lossBefore)
    signals.push({
      id: "repeated-losses",
      level: "alert",
      title: "Pérdidas dos años seguidos",
      detail: `Perdió plata en ${last.cutoff.slice(0, 4)} y en ${prev?.cutoff.slice(0, 4) ?? ""}.`,
      ...at(last),
    });
  else if (lossNow)
    signals.push({
      id: "loss",
      level: "watch",
      title: "Pérdida en el último año",
      detail: `Cerró ${last.cutoff.slice(0, 4)} con pérdida neta.`,
      ...at(last),
    });
  else if (
    last.lines.netIncome &&
    prev?.lines.netIncome &&
    prev2?.lines.netIncome &&
    !lossBefore &&
    prev2.lines.netIncome.value >= 0
  )
    signals.push({
      id: "profitable",
      level: "good",
      title: "Utilidades tres años seguidos",
      detail: "Ganó plata en los últimos tres cierres.",
      ...at(last),
    });

  const g = growth(last, prev, "revenue");
  if (g !== null && g <= -20)
    signals.push({
      id: "revenue-drop",
      level: "watch",
      title: "Ventas cayendo fuerte",
      detail: `Los ingresos bajaron ${pct(-g)} frente al año anterior.`,
      ...at(last),
    });

  const cover = r.get("interestCoverage");
  if (cover !== undefined && cover < 1.5 && (last.lines.financeCosts?.value ?? 0) > 0)
    signals.push({
      id: "interest-coverage",
      level: "watch",
      title: cover < 1 ? "No cubre sus intereses" : "Apenas cubre sus intereses",
      detail:
        cover < 0
          ? "Su operación da pérdida, así que no alcanza a cubrir los costos financieros."
          : `La utilidad operacional cubre ${times(cover)} veces los costos financieros.`,
      ...at(last),
    });

  const ocf = last.lines.operatingCashFlow?.value;
  if (ocf !== undefined && ocf < 0 && (last.lines.netIncome?.value ?? 0) > 0)
    signals.push({
      id: "cash-vs-profit",
      level: "watch",
      title: "Gana en papel, pero no genera caja",
      detail: "Reporta utilidad, pero su operación consumió efectivo.",
      ...at(last),
    });

  const opinion = profile?.auditorOpinion?.toLowerCase() ?? "";
  // The source answers "01. ABSTENCIÓN DE OPINIÓN", "02. CON SALVEDAD", "03. LIMPIO" or "04. NEGATIVO".
  if (/con salvedad|advers|abstenci|negativ/.test(opinion))
    signals.push({
      id: "auditor",
      level: "alert",
      title: "El revisor fiscal tiene reparos",
      detail: `Opinión: ${opinion.replace(/^\d+\.\s*/, "")}.`,
      ...at(last),
    });

  const status = profile?.status?.toLowerCase() ?? "";
  if (status && !status.includes("activa"))
    signals.push({
      id: "status",
      level: "alert",
      title: `Estado: ${profile?.status ?? ""}`,
      detail: "La sociedad no figura como activa.",
      ...at(last),
    });

  const level: Level = signals.some((s) => s.level === "alert")
    ? "alert"
    : signals.some((s) => s.level === "watch")
      ? "watch"
      : "good";
  return { signals, level };
}
