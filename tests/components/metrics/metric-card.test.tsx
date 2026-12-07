import { beforeAll, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MetricCard } from "@/components/metrics/cards/metric-card";

const data = [
  { presential: "true", count: 6 },
  { presential: "false", count: 4 },
];

const getLabel = (key: string) => (key === "true" ? "Presencial" : "Não presencial");

describe("MetricCard — hint and sub-items", () => {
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

  it("renders a hint next to the label of the matching row only", () => {
    render(
      <MetricCard
        title="Atendimento"
        data={data}
        getKey={(i) => i.presential}
        getLabel={getLabel}
        getHint={(key) => (key === "false" ? "Inclui actos médicos" : undefined)}
      />
    );
    expect(screen.getAllByText("Inclui actos médicos")).toHaveLength(1);
  });

  it("renders sub-items with count and percentage of the card total", () => {
    render(
      <MetricCard
        title="Atendimento"
        data={data}
        getKey={(i) => i.presential}
        getLabel={getLabel}
        getSubItems={(key) =>
          key === "false"
            ? [{ key: "phone", label: "Consultas Telefónicas", count: 3 }]
            : []
        }
      />
    );
    expect(screen.getByText("Consultas Telefónicas")).toBeInTheDocument();
    // 3 of the 10 consultations in the card
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("30.0%")).toBeInTheDocument();
  });

  it("does not change the parent rows' percentages", () => {
    render(
      <MetricCard
        title="Atendimento"
        data={data}
        getKey={(i) => i.presential}
        getLabel={getLabel}
        getSubItems={(key) =>
          key === "false"
            ? [{ key: "phone", label: "Consultas Telefónicas", count: 3 }]
            : []
        }
      />
    );
    expect(screen.getByText("60.0%")).toBeInTheDocument();
    expect(screen.getByText("40.0%")).toBeInTheDocument();
  });

  it("renders unchanged without the optional props", () => {
    render(
      <MetricCard
        title="Atendimento"
        data={data}
        getKey={(i) => i.presential}
        getLabel={getLabel}
      />
    );
    expect(screen.getByText("Presencial")).toBeInTheDocument();
    expect(screen.queryByText("Inclui actos médicos")).not.toBeInTheDocument();
  });

  it("shows the sub-item tooltip when hovering its info icon", async () => {
    render(
      <MetricCard
        title="Atendimento"
        data={data}
        getKey={(i) => i.presential}
        getLabel={getLabel}
        getSubItems={(key) =>
          key === "false"
            ? [
                {
                  key: "phone",
                  label: "Consultas Telefónicas",
                  count: 3,
                  tooltip: "Inclui todas as tipologias, exceto actos médicos",
                },
              ]
            : []
        }
      />
    );
    // The label stays plain text; the explanation sits behind an info icon
    await userEvent.hover(
      screen.getByRole("button", {
        name: "Inclui todas as tipologias, exceto actos médicos",
      })
    );
    expect(
      await screen.findByRole("tooltip")
    ).toHaveTextContent("Inclui todas as tipologias, exceto actos médicos");
  });
});
