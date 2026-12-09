import { describe, expect, it } from "vitest";
import { handleError, ErrorMessages } from "@/errors";

const DUPLICATE_MESSAGE =
  "Já existe uma consulta com esta data e número de processo.";

const uniqueViolation = (constraint: string) => ({
  code: "23505",
  message: `duplicate key value violates unique constraint "${constraint}"`,
  details: "Key (date, process_number)=(2026-01-01, 123) already exists.",
});

describe("handleError: consultation unique violation", () => {
  it("maps the per-user constraint to the friendly duplicate message", () => {
    const result = handleError(
      uniqueViolation("consultations_unique_user_date_process")
    );
    expect(result.userMessage).toBe(DUPLICATE_MESSAGE);
  });

  it("still maps the legacy constraint name (until the migration is applied)", () => {
    const result = handleError(
      uniqueViolation("consultations_unique_date_process")
    );
    expect(result.userMessage).toBe(DUPLICATE_MESSAGE);
  });

  it("does not map unrelated unique violations", () => {
    const result = handleError(uniqueViolation("specialties_code_key"));
    expect(result.userMessage).toBe(ErrorMessages.UNKNOWN);
  });
});
