import { describe, expect, it } from "vitest";
import { CompanyIndex, cityName, nameKey } from "../src/index.js";
import { INDEX, SECTORS } from "./fixtures.js";

const index = new CompanyIndex(INDEX);

describe("CompanyIndex", () => {
  it("repairs text on load", () => {
    expect(index.byNit("900333333")?.sector).toBe("Elaboración de productos de panadería");
    expect(index.byNit("nope")).toBeUndefined();
    expect(index.built).toBe("2026-12-23");
  });

  it("finds a NIT, with or without its check digit", () => {
    expect(index.search("900.111.111").mode).toBe("nit");
    expect(index.search("NIT 9001111115").hits[0]?.company.name).toBe("TRANSPORTES DEL NORTE SAS");
  });

  it("matches names, tolerates typos and unfinished words", () => {
    expect(index.search("panaderia espiga").hits[0]?.company.nit).toBe("900333333");
    expect(index.search("constructora andez").hits[0]?.company.nit).toBe("900444444");
    expect(index.search("transpor").hits[0]?.company.nit).toBe("900111111");
    expect(
      index
        .search("andes")
        .hits.map((h) => h.company.nit)
        .sort(),
    ).toEqual(["900444444", "900555555"]);
  });

  it("turns places into filters", () => {
    const r = index.search("transporte en antioquia");
    expect(r.filters).toEqual({ department: "ANTIOQUIA" });
    expect(r.hits.map((h) => h.company.nit)).toEqual(["900111111"]);
    expect(index.search("carga cali").filters).toEqual({ city: "CALI" });
    expect(index.search("logistica bogota").filters).toEqual({ department: "BOGOTA D.C." });
    expect(index.search("antioquia").hits.map((h) => h.company.nit)).toEqual([
      "900111111",
      "900333333",
    ]);
  });

  it("goes hybrid with sector embeddings", () => {
    expect(index.semantic).toBe(false);
    const hybrid = new CompanyIndex(INDEX).withSectors(SECTORS);
    expect(hybrid.semantic).toBe(true);
    expect(hybrid.sectorModel).toBe("toy");
    // "mensajería" shares no word with "transporte de carga": only the embedding finds it.
    const r = hybrid.search("empresas de mensajeria", { queryVector: [1, 0, 0] });
    expect(r.mode).toBe("hybrid");
    expect(r.hits.map((h) => h.company.nit)).toContain("900222222");
    expect(r.hits[0]?.why.sector?.label).toMatch(/transporte/i);
    expect(
      hybrid.search("pan", { queryVector: [0, 1, 0], department: "ANTIOQUIA" }).hits[0]?.company
        .nit,
    ).toBe("900333333");
    expect(hybrid.search("algo", { queryVector: [0, 0, 0] }).mode).toBe("lexical");
    expect(hybrid.search("", { ciiu: "F41" }).hits[0]?.company.nit).toBe("900444444");
  });

  it("puts exact and prefix name matches first, even when the name contains a place", () => {
    const r = index.search("Constructora Andes S.A.");
    expect(r.hits[0]?.why.name).toBe("exact");
    expect(r.filters).toEqual({});
    expect(index.search("andes logist").hits[0]?.company.nit).toBe("900555555");
    expect(index.search("panaderia la").hits[0]?.why.name).toBe("prefix");
  });
});

describe("names and places", () => {
  it("normalises names and multi-word cities", () => {
    expect(nameKey("C&C Constructora S.A.S. en liquidación")).toBe("c c constructora");
    expect(nameKey("Mundo Orgánico Sociedad por Acciones Simplificada")).toBe("mundo organico");
    expect(cityName("SAN-VICENTE-DEL-CAGUAN-CAQUETA", "CAQUETA")).toBe("san vicente del caguan");
    expect(cityName("BOGOTA-D.C.-BOGOTA D.C.", "BOGOTA D.C.")).toBe("bogota");
    expect(cityName("CALI", "")).toBe("cali");
  });
});
