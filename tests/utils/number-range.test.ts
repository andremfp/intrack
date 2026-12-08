import { describe, expect, it } from "vitest";

import { getNumberRangeError } from "@/utils/number-range";

// ---------------------------------------------------------------------------
// getNumberRangeError — decimals (max decimal places), e.g. IMC: 0–50, 1 decimal
// ---------------------------------------------------------------------------

const imc = { label: "IMC", min: 0, max: 50, decimals: 1 };
const message = "O campo IMC deve ser um número com até 1 casa decimal entre 0 e 50.";

describe("getNumberRangeError — decimals", () => {
  it.each([0, 24, 24.5, 24.3, 18.7, 50, "24.5", "24", " 24.5 "])(
    "accepts %s",
    (value) => {
      expect(getNumberRangeError(imc, value)).toBeNull();
    },
  );

  it.each([24.55, 24.05, "24.55", "0.01"])(
    "rejects %s (too many decimal places)",
    (value) => {
      expect(getNumberRangeError(imc, value)).toBe(message);
    },
  );

  it.each([-0.1, 50.1, 51, "abc", Number.NaN])(
    "rejects %s (out of range or not a number)",
    (value) => {
      expect(getNumberRangeError(imc, value)).toBe(message);
    },
  );

  it.each([null, undefined, "", "   "])("accepts empty value %j", (value) => {
    expect(getNumberRangeError(imc, value)).toBeNull();
  });

  it("uses the plural wording for two or more decimal places", () => {
    expect(
      getNumberRangeError({ label: "X", decimals: 2 }, 1.234),
    ).toBe("O campo X deve ser um número com até 2 casas decimais.");
  });

  it("keeps the integer wording when `integer` is set", () => {
    expect(
      getNumberRangeError({ label: "PAS", min: 0, max: 230, integer: true }, 120.5),
    ).toBe("O campo PAS deve ser um número inteiro entre 0 e 230.");
  });
});
