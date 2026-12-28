// Merge the newest monthly insolvency list from Supersociedades into data/insolvency.json.gz.
// Usage: pnpm --filter @duediligente/core insolvency
// The list only has open cases, so companies that leave it keep the last month they were seen.
// The site does not send its intermediate certificate: scripts/certs has it (expires Nov 2027).
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
import { strFromU8, unzipSync } from "fflate";

const PAGE = "https://www.supersociedades.gov.co/web/procedimientos-de-insolvencia/informes";
const FILE = new URL("../data/insolvency.json.gz", import.meta.url);
const MONTHS = [
  "ENERO",
  "FEBRERO",
  "MARZO",
  "ABRIL",
  "MAYO",
  "JUNIO",
  "JULIO",
  "AGOSTO",
  "SEPTIEMBRE",
  "OCTUBRE",
  "NOVIEMBRE",
  "DICIEMBRE",
];
const text = (s) =>
  s
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .trim();

async function get(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/** First sheet as rows of strings, enough for a plain table. */
function sheet(xlsx) {
  const files = unzipSync(new Uint8Array(xlsx));
  const read = (n) => (files[n] ? strFromU8(files[n]) : "");
  const shared = [...read("xl/sharedStrings.xml").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) =>
    text(m[1]),
  );
  const xml = read("xl/worksheets/sheet1.xml");
  return [...xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map((r) => {
    const row = {};
    for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const col = /\br="([A-Z]+)/.exec(c[1])?.[1];
      const raw = /<v>([\s\S]*?)<\/v>/.exec(c[2] ?? "")?.[1];
      const v = /\bt="s"/.test(c[1]) ? shared[Number(raw)] : (raw ?? text(c[2] ?? ""));
      if (col && v) row[col] = v;
    }
    return row;
  });
}

const page = (await get(PAGE)).toString("utf8").replace(/&amp;/g, "&");
const newest = [
  ...page.matchAll(
    /href="([^"]*\/Base-Soporte-Insolvencia-(20\d\d)-CORTE-([A-Z]+)\.xlsx\/[^"]*)"/gi,
  ),
]
  .map(([, url, year, month]) => ({ url, month: MONTHS.indexOf(month.toUpperCase()) + 1, year }))
  .filter((x) => x.month > 0)
  .map((x) => ({ url: x.url, at: `${x.year}-${String(x.month).padStart(2, "0")}` }))
  .sort((a, b) => b.at.localeCompare(a.at))[0];
if (!newest) throw new Error("no monthly list found: the page changed");

const old = JSON.parse(gunzipSync(readFileSync(FILE)).toString("utf8"));
if (newest.at <= old.asOf) {
  console.log(`up to date (${old.asOf})`);
  process.exit(0);
}

const rows = sheet(await get(new URL(newest.url, PAGE).href));
const at = rows.findIndex((r) => Object.values(r).includes("NIT"));
const col = (name) =>
  Object.entries(rows[at] ?? {}).find(([, v]) => v.toUpperCase().startsWith(name))?.[0];
const [nitCol, kindCol, yearCol, dateCol] = ["NIT", "PROCESO", "AÑO", "FECHA AUTO ADM"].map(col);
if (!nitCol || !kindCol) throw new Error("the list has other columns now");
const known = new Set(
  JSON.parse(
    gunzipSync(readFileSync(new URL("../data/companies.json.gz", import.meta.url))).toString(),
  ).rows.map((r) => r[0]),
);
const merged = new Map(old.rows.map((r) => [r[0], r]));
let listed = 0;
for (const r of rows.slice(at + 1)) {
  const nit = (r[nitCol] ?? "").replace(/\D/g, "");
  // Companies only. The list also has people, who do not belong here.
  if (!/^[89]\d{8}$/.test(nit) || !known.has(nit)) continue;
  const p = (r[kindCol] ?? "").toUpperCase();
  const kind = p.includes("LIQUID") ? "L" : p.includes("EJEC") ? "A" : "R";
  const serial = Number(dateCol && r[dateCol]);
  const opened =
    serial > 30_000
      ? new Date((serial - 25_569) * 86_400_000).toISOString().slice(0, 7)
      : (/^20\d\d/.exec(r[yearCol] ?? "")?.[0] ?? "");
  const before = merged.get(nit);
  merged.set(nit, [nit, kind, before?.[2] || opened, newest.at]);
  listed++;
}
// A layout change must not look like a month without cases.
if (listed < 1500) throw new Error(`only ${listed} companies read: check the list`);
const out = {
  source: old.source,
  asOf: newest.at,
  rows: [...merged.values()].sort((a, b) => a[0].localeCompare(b[0])),
};
writeFileSync(FILE, gzipSync(JSON.stringify(out), { level: 9 }));
console.log(`${newest.at}: ${listed} companies listed, ${out.rows.length} in total`);
