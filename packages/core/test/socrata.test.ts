import { describe, expect, it } from "vitest";
import { Socrata, SourceError, Supersociedades, literal } from "../src/index.js";
import { HEALTHY, rows } from "./fixtures.js";

const noWait = { sleep: () => Promise.resolve() };

function reply(status: number, body: unknown = []): Response {
  return new Response(JSON.stringify(body), { status });
}

describe("Socrata", () => {
  it("builds the query, sends the token and retries transient errors", async () => {
    const urls: string[] = [];
    const answers = [reply(429), reply(500), reply(200, [{ a: "1" }])];
    const s = new Socrata({
      ...noWait,
      appToken: "tok",
      fetch: (url, init) => {
        urls.push(url);
        expect((init?.headers as Record<string, string>)["X-App-Token"]).toBe("tok");
        return Promise.resolve(answers.shift() as Response);
      },
    });
    await expect(s.query("abcd-1234", { $limit: 5 })).resolves.toEqual([{ a: "1" }]);
    expect(urls).toHaveLength(3);
    expect(urls[0]).toBe("https://www.datos.gov.co/resource/abcd-1234.json?%24limit=5");
  });

  it("fails on bad ids, client errors and persistent network errors", async () => {
    const s = new Socrata({ ...noWait, retries: 1, fetch: () => Promise.resolve(reply(400)) });
    await expect(s.query("bad", {})).rejects.toThrow(SourceError);
    await expect(s.query("abcd-1234", {})).rejects.toMatchObject({ status: 400 });
    const down = new Socrata({
      ...noWait,
      retries: 1,
      fetch: () => Promise.reject(new Error("offline")),
    });
    await expect(down.query("abcd-1234", {})).rejects.toThrow("network error");
    const recovers = [Promise.reject(new Error("blip")), Promise.resolve(reply(200, []))];
    await expect(
      new Socrata({ ...noWait, fetch: () => recovers.shift() as Promise<Response> }).query(
        "abcd-1234",
        {},
      ),
    ).resolves.toEqual([]);
  });

  it("escapes literals and has real defaults", () => {
    expect(literal("O'Brien")).toBe("'O''Brien'");
    expect(new Socrata()).toBeInstanceOf(Socrata);
  });
});

describe("Supersociedades", () => {
  it("fetches the three statements and the profile", async () => {
    const asked: string[] = [];
    const s = new Supersociedades(
      new Socrata({
        fetch: (url) => {
          asked.push(url);
          if (url.includes("pfdp-zks5"))
            return Promise.resolve(reply(200, rows("2024-12-31", HEALTHY)));
          if (url.includes("6hqw-m3dm"))
            return Promise.resolve(
              reply(200, [
                {
                  fecha_corte: "2024-12-31T00:00:00.000",
                  concepto: "Estado actual",
                  valor: "ACTIVA",
                },
              ]),
            );
          return Promise.resolve(reply(200, []));
        },
      }),
    );
    const filings = await s.filings("900111111", 2020);
    expect(filings[0]?.lines.totalAssets?.value).toBe(1000);
    expect(asked.filter((u) => u.includes("2020-01-01"))).toHaveLength(3);
    expect((await s.profile("900111111"))?.status).toBe("ACTIVA");
    await expect(s.filings("12; drop")).rejects.toThrow("invalid NIT");
    await expect(s.profile("x")).rejects.toThrow("invalid NIT");
    await s.filings("900111111");
  });
});
