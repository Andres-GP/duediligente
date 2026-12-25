import { expect, it } from "vitest";
import { titleCase } from "@/lib/text";

it("keeps legal forms in capitals and small words in lowercase", () => {
  expect(titleCase("BAVARIA & CIA S.C.A")).toBe("Bavaria & Cia S.C.A");
  expect(titleCase("SANCHEZ Y ESCOBAR RODAMIENTOS SAS")).toBe("Sanchez y Escobar Rodamientos SAS");
  expect(titleCase("CERVECERIA DEL VALLE S.A.")).toBe("Cerveceria del Valle S.A.");
  expect(titleCase("LA CASA (ANTES OTRA)")).toBe("La Casa (Antes Otra)");
  expect(titleCase("BOGOTA D.C.")).toBe("Bogota D.C.");
});
