import { describe, expect, it } from "vitest";
import { AskRequest, SECTIONS } from "@/lib/types";

describe("AskRequest", () => {
  it("validates questions and caps history", () => {
    expect(AskRequest.parse({ question: " ¿Está sana? " })).toEqual({
      question: "¿Está sana?",
      history: [],
    });
    expect(AskRequest.safeParse({ question: "x" }).success).toBe(false);
    const history = Array.from({ length: 9 }, () => ({ role: "user", text: "a" }));
    expect(AskRequest.safeParse({ question: "hola", history }).success).toBe(false);
    expect(
      AskRequest.safeParse({ question: "hola", history: [{ role: "system", text: "x" }] }).success,
    ).toBe(false);
  });

  it("names every CIIU section", () => {
    expect(Object.keys(SECTIONS)).toHaveLength(21);
  });
});
