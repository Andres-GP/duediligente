import { CompanyIndex, Socrata, Supersociedades } from "@duediligente/core";
import { describe, expect, it } from "vitest";
import { LiveData, type Embedder } from "../src/index.js";

const index = new CompanyIndex({
  built: "x",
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
  rows: [
    [
      "900111111",
      "TRANSPORTES NORTE SAS",
      "ANTIOQUIA",
      "MEDELLIN-ANTIOQUIA",
      "H4923",
      "Transporte de carga",
      "ACTIVA",
      2025,
      "",
    ],
    [
      "900222222",
      "PAN DE ORO SAS",
      "VALLE",
      "CALI-VALLE",
      "C1081",
      "Panadería",
      "ACTIVA",
      2025,
      "",
    ],
  ],
}).withSectors({
  model: "toy",
  dimensions: 2,
  sectors: [
    { ciiu: "H4923", label: "Transporte de carga", vector: [1, 0] },
    { ciiu: "C1081", label: "Panadería", vector: [0, 1] },
  ],
});

function source(counter: { n: number }, fail = false) {
  return new Supersociedades(
    new Socrata({
      retries: 0,
      fetch: () => {
        counter.n++;
        return fail ? Promise.reject(new Error("down")) : Promise.resolve(new Response("[]"));
      },
    }),
  );
}

const embedder = (vector: number[] | Error): Embedder => ({
  model: "toy",
  dimensions: 2,
  embed: () => (vector instanceof Error ? Promise.reject(vector) : Promise.resolve([vector])),
});

describe("LiveData", () => {
  it("embeds the query for hybrid search, and falls back to lexical", async () => {
    const counter = { n: 0 };
    const hybrid = new LiveData(index, source(counter), embedder([1, 0]));
    expect((await hybrid.search("mensajeria")).hits[0]?.company.nit).toBe("900111111");
    expect((await hybrid.search("900222222")).mode).toBe("nit");
    const broken = new LiveData(index, source(counter), embedder(new Error("quota")));
    expect((await broken.search("pan")).mode).toBe("lexical");
    expect((await new LiveData(index, source(counter)).search("pan")).hits[0]?.company.nit).toBe(
      "900222222",
    );
  });

  it("caches filings and profiles, evicts the oldest and expires them", async () => {
    const counter = { n: 0 };
    let now = 0;
    const data = new LiveData(index, source(counter), null, {
      cacheSize: 1,
      ttlMs: 100,
      now: () => now,
    });
    await data.filings("900111111");
    await data.filings("900111111");
    expect(counter.n).toBe(3); // three statements, fetched once
    await data.profile("900111111");
    await data.profile("900111111");
    expect(counter.n).toBe(4);
    await data.filings("900222222"); // evicts 900111111
    await data.filings("900111111");
    expect(counter.n).toBe(10);
    now = 200;
    await data.filings("900111111");
    expect(counter.n).toBe(13);
  });

  it("does not cache failures", async () => {
    const counter = { n: 0 };
    const data = new LiveData(index, source(counter, true));
    await expect(data.profile("900111111")).rejects.toThrow();
    await expect(data.profile("900111111")).rejects.toThrow();
    expect(counter.n).toBe(2);
  });
});
