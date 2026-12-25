import { describe, expect, it } from "vitest";
import { assess, growth, ratios, toFilings, type Profile } from "../src/index.js";
import { HEALTHY, filing, rows } from "./fixtures.js";

const profile = (auditorOpinion: string): Profile => ({
  nit: "900111111",
  name: "ACME",
  status: "ACTIVA",
  ciiu: null,
  department: null,
  city: null,
  legalForm: null,
  activity: null,
  auditorOpinion,
  lastCutoff: null,
});
const last = filing("2024-12-31", { netIncome: 1 });
const auditor = (opinion: string) =>
  assess([last], profile(opinion)).signals.find((s) => s.id === "auditor");

describe("auditor opinion", () => {
  it("alerts on every value the source uses except a clean one", () => {
    expect(auditor("04. NEGATIVO")).toMatchObject({ level: "alert", detail: "Opinión: negativo." });
    expect(auditor("02. CON SALVEDAD")).toBeDefined();
    expect(auditor("01. ABSTENCIÓN DE OPINIÓN")).toBeDefined();
    expect(auditor("03. LIMPIO")).toBeUndefined();
  });
});

describe("a year filed twice", () => {
  it("uses the newest filing and never mixes the two", () => {
    const first = rows("2024-12-31", HEALTHY, { numero_radicado: "2025-01-000001" });
    const fixed = rows(
      "2024-12-31",
      { ...HEALTHY, "Total de activos": 1100 },
      { numero_radicado: "2025-01-000009" },
    );
    for (const all of [
      [...first, ...fixed],
      [...fixed, ...first],
    ]) {
      const [f] = toFilings(all);
      expect(f?.filing).toBe("2025-01-000009");
      expect(f?.lines.totalAssets?.value).toBe(1100);
      expect(new Set(Object.values(f?.lines ?? {}).map((v) => v.filing)).size).toBe(1);
    }
  });
});

describe("skipped years", () => {
  it("are not compared as if they were consecutive", () => {
    const a = filing("2024-12-31", { revenue: 50, netIncome: -1 });
    const b = filing("2022-12-31", { revenue: 100, netIncome: -1 });
    expect(growth(a, b, "revenue")).toBeNull();
    const ids = assess([a, b], null).signals.map((s) => s.id);
    expect(ids).toContain("loss");
    expect(ids).not.toContain("repeated-losses");
    expect(ids).not.toContain("revenue-drop");
  });
});

it("skips leverage over negative equity", () => {
  const f = filing("2024-12-31", { totalLiabilities: 10, equity: -2 });
  expect(ratios(f).map((r) => r.name)).not.toContain("debtToEquity");
});

it("explains negative interest coverage in words", () => {
  const f = filing("2024-12-31", { operatingProfit: -30, financeCosts: 10 });
  const s = assess([f], null).signals.find((x) => x.id === "interest-coverage");
  expect(s?.title).toBe("No cubre sus intereses");
  expect(s?.detail).not.toMatch(/\d/);
});
