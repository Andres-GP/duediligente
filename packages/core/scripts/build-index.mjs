// Build the company index from Supersociedades' cover pages on datos.gov.co.
// Usage: node scripts/build-index.mjs   (optional SOCRATA_APP_TOKEN)
// Writes data/companies.json.gz: one row per NIT, from its latest filing.
import { writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const BASE = "https://www.datos.gov.co/resource/6hqw-m3dm.json";
// The source stores accented letters as U+FFFD, so the labels are spelled that way.
// Exact matches use the index; LIKE scans 9.6 million rows and times out.
const R = "\uFFFD";
const FIELDS = {
  name: [`Raz${R}n social de la sociedad`],
  status: ["Estado actual"],
  department: [`Departamento de la direcci${R}n del domicilio`],
  city: [`Ciudad de la direcci${R}n del domicilio`],
  ciiu: [
    `Clasificaci${R}n Industrial Internacional Uniforme Versi${R}n 4 A.C (CIIU)`,
    `Clasificaci${R}n Industrial Internacional Uniforme Versi${R}n 4 A.C`,
  ],
  activity: ["Objeto social principal"],
};
const PAGE = 50_000;
const headers = { accept: "application/json" };
if (process.env.SOCRATA_APP_TOKEN) headers["X-App-Token"] = process.env.SOCRATA_APP_TOKEN;

async function page(pattern, offset) {
  const qs = new URLSearchParams({
    $select: "nit, fecha_corte, valor",
    $where: `concepto = '${pattern}'`,
    $order: ":id",
    $limit: String(PAGE),
    $offset: String(offset),
  });
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${BASE}?${qs}`, { headers });
    if (res.ok) return res.json();
    if (attempt < 4 && (res.status === 429 || res.status >= 500)) {
      await new Promise((r) => setTimeout(r, 2000 * 2 ** attempt));
      continue;
    }
    throw new Error(`datos.gov.co answered ${res.status}`);
  }
}

// U+FFFD is kept: the core repairs accents when the index is loaded.
const clean = (v) => (v ?? "").replace(/\s+/g, " ").trim();
// Keep, per company and field, the value from its most recent cutoff.
const companies = new Map();
for (const [field, patterns] of Object.entries(FIELDS)) {
  for (const pattern of patterns) {
    let offset = 0;
    for (;;) {
      const rows = await page(pattern, offset);
      for (const r of rows) {
        const c = companies.get(r.nit) ?? { nit: r.nit, last: "", at: {} };
        const cutoff = r.fecha_corte.slice(0, 10);
        const value = clean(r.valor);
        if (value && cutoff >= (c.at[field] ?? "")) {
          c[field] = value;
          c.at[field] = cutoff;
        }
        if (cutoff > c.last) c.last = cutoff;
        companies.set(r.nit, c);
      }
      process.stderr.write(`${field}: ${offset + rows.length}\r`);
      if (rows.length < PAGE) break;
      offset += PAGE;
    }
    process.stderr.write("\n");
  }
}

const rows = [...companies.values()]
  .filter((c) => c.name)
  .map((c) => {
    const [code, ...label] = (c.ciiu ?? "").split(" - ");
    return [
      c.nit,
      c.name,
      c.department ?? "",
      c.city ?? "",
      code ?? "",
      label.join(" - "),
      c.status ?? "",
      Number(c.last.slice(0, 4)) || 0,
      (c.activity ?? "").slice(0, 160),
    ];
  })
  .sort((a, b) => a[0].localeCompare(b[0]));

// Gzipped: 11 MB of JSON becomes about 2 MB in the repository.
const payload = JSON.stringify({
  source: "Supersociedades, datos.gov.co dataset 6hqw-m3dm",
  built: new Date().toISOString().slice(0, 10),
  columns: [
    "nit",
    "name",
    "department",
    "city",
    "ciiu",
    "sector",
    "status",
    "lastYear",
    "activity",
  ],
  rows,
});
writeFileSync(
  new URL("../data/companies.json.gz", import.meta.url),
  gzipSync(payload, { level: 9 }),
);
console.log(`${rows.length} companies`);
