/** Colombian tax ids. The check digit is the DIAN's: a weighted sum modulo 11. */

const WEIGHTS = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];

export function checkDigit(nit: string): number {
  const sum =
    Array.from(nit)
      .reverse()
      .reduce((s, d, i) => s + Number(d) * (WEIGHTS[i] ?? 0), 0) % 11;
  return sum > 1 ? 11 - sum : sum;
}

/**
 * Company NITs in free text: a pasted column, a CSV or an e-mail. Accepts "860.005.224-6",
 * "860005224-6", "8600052246" and "860005224". Phones and personal ids are left out: a company
 * NIT has nine digits and starts with 8 or 9.
 */
export function findNits(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(
    /(?<![\d.])([89]\d{2}[. ]?\d{3}[. ]?\d{3})(?:\s?-\s?(\d)|(\d))?(?![\d]|\.\d)/g,
  )) {
    const nit = (m[1] ?? "").replace(/\D/g, "");
    // Ten digits in a row are a NIT only when the last one checks.
    if (m[3] !== undefined && Number(m[3]) !== checkDigit(nit)) continue;
    out.add(nit);
  }
  return [...out];
}
