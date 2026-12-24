import { formatCop } from "@duediligente/core";

interface Point {
  readonly year: string;
  readonly revenue: number | null;
  readonly netIncome: number | null;
  readonly growth: number | null;
}

/** Revenue bars with net income inside them; losses drop below the baseline. Plain SVG, no library. */
export function Trend({ points }: { points: readonly Point[] }) {
  const values = points.flatMap((p) => [p.revenue ?? 0, p.netIncome ?? 0]);
  const max = Math.max(1, ...values);
  const min = Math.min(0, ...values);
  const h = 180;
  const zero = (max / (max - min)) * h;
  const y = (v: number) => zero - (v / (max - min)) * h;
  const w = 100 / Math.max(1, points.length);
  return (
    <figure className="mt-4">
      <svg
        viewBox={`0 0 100 ${String(h + 24)}`}
        preserveAspectRatio="none"
        className="h-56 w-full"
        role="img"
        aria-label="Ingresos y ganancia neta por año"
      >
        <line
          x1="0"
          x2="100"
          y1={zero}
          y2={zero}
          stroke="var(--ink-4)"
          strokeWidth="0.3"
          vectorEffect="non-scaling-stroke"
        />
        {points.map((p, i) => {
          const x = i * w + w * 0.18;
          const bw = w * 0.64;
          const rev = p.revenue ?? 0;
          const net = p.netIncome ?? 0;
          return (
            <g key={p.year}>
              <title>{`${p.year}: ingresos ${p.revenue === null ? "—" : formatCop(p.revenue)}, ganancia ${p.netIncome === null ? "—" : formatCop(p.netIncome)}`}</title>
              <rect
                x={x}
                width={bw}
                y={Math.min(y(rev), zero)}
                height={Math.abs(y(rev) - zero)}
                fill="var(--surface-2)"
                rx="0.6"
              />
              <rect
                x={x + bw * 0.25}
                width={bw * 0.5}
                y={Math.min(y(net), zero)}
                height={Math.max(0.5, Math.abs(y(net) - zero))}
                fill={net < 0 ? "var(--alert)" : "var(--brand)"}
                rx="0.4"
              />
            </g>
          );
        })}
      </svg>
      <figcaption
        className="mt-1 grid text-[11px] text-ink-3 tabular"
        style={{ gridTemplateColumns: `repeat(${String(points.length)}, 1fr)` }}
      >
        {points.map((p) => (
          <span key={p.year} className="text-center">
            {p.year}
            {p.growth !== null && (
              <span className={`block ${p.growth < 0 ? "text-alert" : "text-good"}`}>
                {p.growth > 0 ? "+" : ""}
                {p.growth.toLocaleString("es-CO")} %
              </span>
            )}
          </span>
        ))}
      </figcaption>
      <p className="mt-3 flex gap-4 text-xs text-ink-3">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-surface-2 ring-1 ring-ink-4" /> ingresos
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-brand" /> ganancia neta
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-alert" /> pérdida
        </span>
      </p>
    </figure>
  );
}
