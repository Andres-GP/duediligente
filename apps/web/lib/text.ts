/** "CERVECERIA DEL VALLE S.A." becomes "Cerveceria Del Valle S.A.", easier to read than all caps. */
export function titleCase(s: string): string {
  return s.toLowerCase().replace(/(^|[\s(/-])\p{L}/gu, (m) => m.toUpperCase());
}

/** Two letters for an avatar. */
export function initials(name: string): string {
  return name
    .replace(/[^\p{L}\d\s]/gu, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0] ?? "")
    .join("")
    .toUpperCase();
}
