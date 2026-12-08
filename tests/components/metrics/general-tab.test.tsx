import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { GeneralTab } from "@/components/metrics/tabs/general-tab";
import { getEmptyMetrics } from "@/lib/api/consultation-metrics";
import type { GeneralTabProps } from "@/components/metrics/helpers";

// Heavy children are stubbed: this test only checks what the tab feeds them.
vi.mock("@/components/metrics/charts/donut-center-chart", () => ({
  DonutCenterChart: (props: {
    title: string;
    centerValue: string | number;
    centerLabel?: string;
    data: Array<{ count: number }>;
  }) => (
    <div data-testid={`donut-${props.title}`}>
      <span>{props.centerValue}</span>
      <span>{props.centerLabel}</span>
      <span data-testid={`slices-${props.title}`}>
        {props.data.reduce((sum, d) => sum + d.count, 0)}
      </span>
    </div>
  ),
}));
vi.mock("@/components/metrics/charts/time-series-chart", () => ({
  TimeSeriesChart: () => null,
}));
vi.mock("@/components/metrics/metrics-toolbar", () => ({
  MetricsToolbar: () => null,
}));

function renderTab() {
  const metrics = {
    ...getEmptyMetrics(),
    totalConsultations: 12,
    totalPatients: 5,
    averageAge: 40,
    bySex: [
      { sex: "f", count: 3 },
      { sex: "m", count: 2 },
    ],
    byAgeRange: [{ range: "18-44", count: 5 }],
  };
  const props = {
    userId: "u1",
    specialty: "mgf",
    filters: {},
    setFilter: vi.fn(),
    metrics,
    hasActiveFilters: false,
    getSexLabel: (s: string) => s,
    onExportExcel: vi.fn(),
    isExportingExcel: false,
    isExportDisabled: false,
    onRefresh: vi.fn(),
    isRefreshing: false,
  } as unknown as GeneralTabProps;
  return render(<GeneralTab {...props} />);
}

describe("GeneralTab — patients vs consultations", () => {
  it("titles the first donut 'Utentes' with the distinct NOC count in the centre", () => {
    renderTab();
    const donut = screen.getByTestId("donut-Utentes");
    expect(donut).toHaveTextContent("5");
    expect(donut).toHaveTextContent("Utentes");
    expect(screen.getByTestId("slices-Utentes")).toHaveTextContent("5");
  });

  it("shows the total number of consultations as its own stat", () => {
    renderTab();
    const strip = screen.getByTestId("total-consultations");
    expect(strip).toHaveTextContent("Consultas Realizadas");
    expect(strip).toHaveTextContent("12");
  });

  it("states the unit / no-AM scope once as muted text", () => {
    renderTab();
    expect(
      screen.getByText(/Unidade de Saúde, sem Acto Médico \(AM\)/)
    ).toHaveClass("text-muted-foreground");
  });
});
