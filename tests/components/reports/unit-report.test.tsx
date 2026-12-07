import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { UnitReportSection } from "@/components/reports/mgf/unit-report";
import type { MGFReportSummary } from "@/reports/report-types";

const baseSummary = (
  autonomyCounts: Record<string, number>
): MGFReportSummary => ({
  totalConsultations: 3,
  typeCounts: { SA: 3 },
  autonomyCounts,
  presentialCounts: { presential: 2, remote: 1 },
});

async function open() {
  // The section is collapsed by default.
  await userEvent.click(
    screen.getByRole("button", { name: /Expandir Unidade de Saúde/ })
  );
}

describe("UnitReportSection autonomy panel", () => {
  it("shows the autonomy breakdown when several levels are reported", async () => {
    render(
      <UnitReportSection
        summary={baseSummary({ observada: 0, parcial: 1, total: 2 })}
      />
    );
    await open();
    expect(screen.getByText("Autonomia", { selector: "p" })).toBeInTheDocument();
  });

  it("hides the autonomy breakdown when only one level is reported", async () => {
    render(<UnitReportSection summary={baseSummary({ total: 3 })} />);
    await open();
    expect(
      screen.queryByText("Autonomia", { selector: "p" })
    ).not.toBeInTheDocument();
  });

  it("explains 'Consultas contabilizadas' as all-year total autonomy when no sample weeks exist", async () => {
    render(<UnitReportSection summary={baseSummary({ total: 3 })} />);
    await open();
    expect(
      screen.getByRole("button", { name: /durante todo o ano/i })
    ).toBeInTheDocument();
  });

  it("explains 'Consultas contabilizadas' by the selected sample weeks when present", async () => {
    render(
      <UnitReportSection
        summary={baseSummary({ parcial: 1, total: 2 })}
        sampleWeeks={[
          {
            weekKey: "2026-01-05",
            startDate: "2026-01-05",
            endDate: "2026-01-11",
            consultations: 3,
            uniqueDays: 3,
          },
        ]}
      />
    );
    await open();
    expect(
      screen.getByRole("button", { name: /amostra selecionada acima/i })
    ).toBeInTheDocument();
  });
});
