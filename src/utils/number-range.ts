import type { SpecialtyField } from "@/constants";

/**
 * Checks a "number" field's value against its `min` / `max` / `integer` /
 * `decimals` constraints. Shared by form and import validation so both report the same
 * message. Empty values pass — use `requiredWhen` to make a field mandatory.
 *
 * @returns the user-facing error message, or null when the value is valid.
 */
export function getNumberRangeError(
  field: Pick<SpecialtyField, "label" | "min" | "max" | "integer" | "decimals">,
  value: unknown,
): string | null {
  const { label, min, max, integer, decimals } = field;
  if (
    min === undefined &&
    max === undefined &&
    !integer &&
    decimals === undefined
  ) {
    return null;
  }

  if (value === null || value === undefined) return null;
  if (typeof value === "string" && value.trim() === "") return null;

  const num = typeof value === "number" ? value : Number(value);

  const noun =
    integer || decimals === 0
      ? "um número inteiro"
      : decimals !== undefined
        ? `um número com até ${decimals} ${decimals === 1 ? "casa decimal" : "casas decimais"}`
        : "um número";
  const bounds =
    min !== undefined && max !== undefined
      ? ` entre ${min} e ${max}`
      : min !== undefined
        ? ` igual ou superior a ${min}`
        : max !== undefined
          ? ` igual ou inferior a ${max}`
          : "";
  const message = `O campo ${label} deve ser ${noun}${bounds}.`;

  if (!Number.isFinite(num)) return message;
  if (integer && !Number.isInteger(num)) return message;
  // Round-trip through toFixed so float noise (24.3 → 24.300000000000001) passes
  if (decimals !== undefined && Number(num.toFixed(decimals)) !== num) {
    return message;
  }
  if (min !== undefined && num < min) return message;
  if (max !== undefined && num > max) return message;
  return null;
}
