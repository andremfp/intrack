import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ConsultationsTab } from "@/components/metrics/tabs/consultations-tab";
import { getEmptyMetrics } from "@/lib/api/consultation-metrics";
import { METRICS_INFO } from "@/components/metrics/info-texts";
import type { MetricsTabProps } from "@/components/metrics/helpers";

// Heavy children are stubbed: this test only checks what the tab renders.
vi.mock("@/components/metrics/metrics-toolbar", () => ({
  MetricsToolbar: () => null,
}));
vi.mock("@/components/metrics/charts/breakdown-chart", () => ({
  BreakdownChart: () => null,
}));
vi.mock("@/components/metrics/charts/icpc2-code-table", () => ({
  ICPC2CodeTable: () => null,
}));
vi.mock("@/components/metrics/charts/referral-metrics", () => ({
  ReferralMetrics: () => null,
}));

function renderTab() {
  const metrics = {
    ...getEmptyMetrics(),
    totalConsultations: 12,
    byImc: [
      { imc: "normal", count: 3 },
      { imc: "obese", count: 1 },
    ],
    byColorectalScreening: [{ colorectalScreening: "sim", count: 2 }],
    byBreastScreening: [{ breastScreening: "N/A", count: 1 }],
    byHtaBpControl: [{ control: "uncontrolled" as const, count: 2 }],
    byHtaMedicationCount: [{ bucket: "2", count: 2 }],
    byHtaMedication: [{ medication: "ieca", count: 2 }],
    byHtaComplication: [{ complication: "macrovascular", count: 1 }],
    byDmHbA1c: [{ bucket: "gt8" as const, count: 2 }],
    byDmMedicationCount: [{ bucket: "1", count: 2 }],
    byDmMedication: [{ medication: "insulina", count: 2 }],
    byDmComplication: [{ complication: "microvasculares", count: 1 }],
    bySmGestationalAge: [{ bucket: "le12" as const, count: 2 }],
    bySmSurveillance: [{ bucket: "4-5" as const, count: 1 }],
    bySmTrimester: [{ trimester: "2t", count: 2 }],
    bySmPlannedPregnancy: [{ value: "sim", count: 1 }],
    bySmPreconceptionConsult: [{ value: "nao", count: 1 }],
    bySmHighRisk: [{ value: "sim", count: 1 }],
  };
  const props = {
    userId: "u1",
    specialty: "mgf",
    filters: {},
    setFilter: vi.fn(),
    metrics,
    hasActiveFilters: false,
    onExportExcel: vi.fn(),
    isExportingExcel: false,
    isExportDisabled: false,
    onRefresh: vi.fn(),
    isRefreshing: false,
  } as unknown as MetricsTabProps;
  return render(<ConsultationsTab {...props} />);
}

describe("ConsultationsTab", () => {
  it("names the field in the card tooltips instead of 'este campo preenchido'", () => {
    expect(METRICS_INFO.unitField("Autonomia")).toContain("“Autonomia”");
    expect(METRICS_INFO.unitPatientField("Álcool")).toContain("“Álcool”");
    expect(METRICS_INFO.unitScreening("Rastreio Cancro da Mama")).toContain(
      "“Rastreio Cancro da Mama”"
    );
    expect(METRICS_INFO.unitField("X")).not.toMatch(/este campo preenchido/);
  });

  it("states the unit scope once as muted text", () => {
    renderTab();
    expect(screen.getByText(METRICS_INFO.unitScope)).toHaveClass(
      "text-muted-foreground"
    );
  });

  it("does not repeat the scope inside the card tooltips", () => {
    expect(METRICS_INFO.unitField("Autonomia")).not.toMatch(/Unidade de Saúde/);
    expect(METRICS_INFO.unitPatientField("Álcool")).not.toMatch(
      /Unidade de Saúde/
    );
    expect(METRICS_INFO.referrals).not.toMatch(/Unidade de Saúde/);
    expect(METRICS_INFO.icpc2).not.toMatch(/Unidade de Saúde/);
  });

  it("shows the IMC and cancer screening cards with readable labels", () => {
    renderTab();
    fireEvent.click(screen.getByRole("button", { name: /História Clínica/ }));
    expect(screen.getByText("IMC")).toBeInTheDocument();
    expect(screen.getByText("Rastreio Cancro Cólon e Recto")).toBeInTheDocument();
    expect(screen.getByText("Rastreio Cancro da Mama")).toBeInTheDocument();
    expect(screen.getByText("Normal (18,5–24,9)")).toBeInTheDocument();
    expect(screen.getByText("Obesidade (≥ 30)")).toBeInTheDocument();
    expect(screen.getByText("Não Aplicável")).toBeInTheDocument();
  });

  it("shows the HTA cards with readable labels", () => {
    renderTab();
    fireEvent.click(screen.getByRole("button", { name: /Hipertensão Arterial/ }));
    expect(screen.getByText("Controlo Tensional")).toBeInTheDocument();
    expect(screen.getByText("Nº de Medicamentos")).toBeInTheDocument();
    expect(screen.getByText("Não controlada (PAS ≥ 140 ou PAD ≥ 90)")).toBeInTheDocument();
    expect(screen.getByText("2 medicamentos")).toBeInTheDocument();
    expect(screen.getByText("IECA")).toBeInTheDocument();
    expect(screen.getByText("Macrovasculares")).toBeInTheDocument();
  });

  it("shows the Diabetes cards with readable labels", () => {
    renderTab();
    fireEvent.click(screen.getByRole("button", { name: /Diabetes/ }));
    expect(screen.getByText("HbA1c")).toBeInTheDocument();
    expect(screen.getByText("> 8%")).toBeInTheDocument();
    expect(screen.getByText("1 medicamento")).toBeInTheDocument();
    expect(screen.getByText("Insulina")).toBeInTheDocument();
    expect(screen.getByText("Microvasculares")).toBeInTheDocument();
  });

  it("shows the Saúde Materna cards with readable labels", () => {
    renderTab();
    fireEvent.click(screen.getByRole("button", { name: /Saúde Materna/ }));
    expect(screen.getByText("IG na 1ª Consulta")).toBeInTheDocument();
    expect(screen.getByText("≤ 12+6 semanas")).toBeInTheDocument();
    expect(screen.getByText("4 a 5 consultas")).toBeInTheDocument();
    expect(screen.getByText("2º Trimestre")).toBeInTheDocument();
    expect(screen.getByText("Gravidez Planeada")).toBeInTheDocument();
    expect(screen.getByText("Consulta Pré-Concepcional")).toBeInTheDocument();
    expect(screen.getByText("Gravidez de Alto Risco")).toBeInTheDocument();
  });
});
