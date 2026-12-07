import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { InfoTooltip } from "@/components/ui/info-tooltip";

describe("InfoTooltip", () => {
  it("renders an accessible trigger labelled with the explanation", () => {
    render(<InfoTooltip>Conta consultas na unidade.</InfoTooltip>);
    expect(
      screen.getByRole("button", { name: "Conta consultas na unidade." })
    ).toBeInTheDocument();
  });
});
