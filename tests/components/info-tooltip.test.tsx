import { beforeAll, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { InfoTooltip } from "@/components/ui/info-tooltip";

describe("InfoTooltip", () => {
  // Radix Tooltip measures its content with ResizeObserver, absent in jsdom
  beforeAll(() => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    );
  });

  it("renders an accessible trigger labelled with the explanation", () => {
    render(<InfoTooltip>Conta consultas na unidade.</InfoTooltip>);
    expect(
      screen.getByRole("button", { name: "Conta consultas na unidade." })
    ).toBeInTheDocument();
  });

  it("keeps line breaks so bullet lists stay readable", async () => {
    const text = "Conta:\n• consultas\n• utentes";
    render(<InfoTooltip>{text}</InfoTooltip>);
    await userEvent.hover(screen.getByRole("button"));
    await screen.findByRole("tooltip");
    const content = document.querySelector("[data-slot='tooltip-content']");
    expect(content).toHaveClass("whitespace-pre-line");
  });
});
