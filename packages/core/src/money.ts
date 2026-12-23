/**
 * Supersociedades reports in thousands of pesos ("MILES DE PESOS"). Display
 * strings use Colombian long-scale names: a billón is 10^12.
 */
export function formatCop(thousands: number): string {
  const pesos = thousands * 1000;
  const abs = Math.abs(pesos);
  const sign = pesos < 0 ? "-" : "";
  const fmt = (n: number, unit: string) =>
    `${sign}$${n.toLocaleString("es-CO", { maximumFractionDigits: 2 })} ${unit}`;
  if (abs >= 1e12) return fmt(abs / 1e12, "billones");
  if (abs >= 1e9) return fmt(abs / 1e9, "mil millones");
  if (abs >= 1e6) return fmt(abs / 1e6, "millones");
  return `${sign}$${abs.toLocaleString("es-CO", { maximumFractionDigits: 0 })}`;
}
