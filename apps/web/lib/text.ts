const LEGAL =
  /^(?:s\.?a\.?s?|s\.?c\.?[as]|s\.?en\.?c|e\.?s\.?[pe]|e\.?u|c\.?i|b\.?i\.?c|d\.?c|ii|iii|iv)\.?[,)]?$/;
const SMALL = new Set(["de", "del", "la", "las", "los", "y", "e", "en"]);

/** "CERVECERIA DEL VALLE S.A." becomes "Cerveceria del Valle S.A.", easier to read than all caps. */
export function titleCase(s: string): string {
  return s
    .toLowerCase()
    .split(/(\s+)/)
    .map((w, i) => {
      if (LEGAL.test(w)) return w.toUpperCase();
      if (i > 0 && SMALL.has(w)) return w;
      return w.replace(/(^|[(/-])\p{L}/gu, (m) => m.toUpperCase());
    })
    .join("");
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
