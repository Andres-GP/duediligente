import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { CompanyIndex, type IndexFile, type SectorVectors } from "@duediligente/core";

const dataDir = join(
  dirname(fileURLToPath(import.meta.resolve("@duediligente/core/package.json"))),
  "data",
);

/** The committed company index, with sector embeddings attached when they exist. */
export function loadIndex(): CompanyIndex {
  const file = JSON.parse(
    gunzipSync(readFileSync(join(dataDir, "companies.json.gz"))).toString("utf8"),
  ) as IndexFile;
  const index = new CompanyIndex(file);
  const sectors = join(dataDir, "sectors.json");
  if (existsSync(sectors))
    index.withSectors(JSON.parse(readFileSync(sectors, "utf8")) as SectorVectors);
  return index;
}
