import { useRef } from "react";
import { DonutCenterChart } from "../charts/donut-center-chart";
import { TimeSeriesChart } from "../charts/time-series-chart";
import type { FilterUIConfig } from "@/components/filters/types";
import { createFilterConfig } from "@/components/filters/helpers";
import { useMemo } from "react";
import { METRICS_GENERAL_ENABLED_FIELDS } from "@/constants";
import type { GeneralTabProps } from "../helpers";
import { mapEnabledFieldsToDataFields } from "../helpers";
import { EmptyMetricsState } from "../empty-metrics-state";
import { MetricsToolbar } from "../metrics-toolbar";
import { METRICS_INFO } from "../info-texts";
import { Card } from "@/components/ui/card";
import { InfoTooltip } from "@/components/ui/info-tooltip";

export function GeneralTab({
  userId,
  specialty,
  filters,
  setFilter,
  metrics,
  hasActiveFilters,
  getSexLabel,
  onExportExcel,
  isExportingExcel,
  isExportDisabled,
  onRefresh,
  isRefreshing,
  implicitFilters,
  excludeType,
}: GeneralTabProps) {
  // Get the data fields that correspond to enabled filter fields for this tab
  const enabledDataFields = useMemo(
    () => mapEnabledFieldsToDataFields(METRICS_GENERAL_ENABLED_FIELDS),
    []
  );

  // Create filterValues that only includes fields enabled for this tab
  // For general tab, also set location to the main location for the specialty
  const filterValues = useMemo(() => {
    const values: Record<string, unknown> = {};
    for (const field of enabledDataFields) {
      values[field] = filters[field as keyof typeof filters];
    }
    return values;
  }, [enabledDataFields, filters]);

  const filterConfig: FilterUIConfig = (createFilterConfig({
    enabledFields: METRICS_GENERAL_ENABLED_FIELDS,
    badgeLocation: "outside",
    filterValues,
    setFilter,
    specialty,
  }) || {
    enabledFields: [],
    badgeLocation: "outside",
    filterValues: {},
    filterSetters: {},
  }) as FilterUIConfig;

  const totalChartRef = useRef<HTMLDivElement | null>(null);
  const ageChartRef = useRef<HTMLDivElement | null>(null);
  const timeSeriesRef = useRef<HTMLDivElement | null>(null);

  // If there are no consultations in the metrics data, show a single
  // empty state instead of rendering multiple empty charts.
  if (metrics.totalConsultations === 0) {
    const disableFilters =
      !hasActiveFilters && metrics.totalConsultations === 0;

    return (
      <EmptyMetricsState
        filterConfig={filterConfig}
        disableFilters={disableFilters}
      />
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0 gap-3 pt-4 pb-6 px-1">
      <MetricsToolbar
        filterConfig={filterConfig}
        hasActiveFilters={!!hasActiveFilters}
        totalConsultations={metrics.totalConsultations}
        onExportExcel={onExportExcel}
        isExportingExcel={isExportingExcel}
        isExportDisabled={isExportDisabled}
        onRefresh={onRefresh}
        isRefreshing={isRefreshing}
        setFilter={setFilter}
        filters={filters}
      />

      <p className="text-xs text-muted-foreground flex-shrink-0">
        {METRICS_INFO.generalScope}
      </p>

      {/* Consultations are counted per visit; the donuts below count patients. */}
      <Card
        data-testid="total-consultations"
        className="flex-shrink-0 items-center gap-1 py-4 text-center"
      >
        <span className="text-5xl font-bold leading-none tabular-nums">
          {metrics.totalConsultations.toLocaleString()}
        </span>
        <div className="flex items-center gap-1.5 text-sm font-medium">
          Consultas Realizadas
          <InfoTooltip>{METRICS_INFO.generalConsultations}</InfoTooltip>
        </div>
      </Card>

      {/* Patient charts (latest consultation per NOC): side-by-side even on small screens */}
      <div className="grid gap-3 grid-cols-2 flex-shrink-0">
        <div className="relative" ref={totalChartRef}>
          <DonutCenterChart
            title="Utentes"
            info={METRICS_INFO.generalPatients}
            data={metrics.bySex.map((s) => ({ sex: s.sex, count: s.count }))}
            getKey={(i) => i.sex}
            getLabel={(sex) => getSexLabel(String(sex))}
            centerValue={metrics.totalPatients.toLocaleString()}
            centerLabel="Utentes"
          />
        </div>
        <div className="relative" ref={ageChartRef}>
          <DonutCenterChart
            title="Idades"
            info={METRICS_INFO.generalAge}
            data={metrics.byAgeRange.map((r) => ({
              range: r.range,
              count: r.count,
            }))}
            getKey={(i) => i.range}
            getLabel={(key) => key}
            centerValue={`${metrics.averageAge.toFixed(1)}`}
            centerLabel="Idade média"
          />
        </div>
      </div>

      {/* Time series chart - takes remaining space */}
      <div className="flex-1 min-h-0 relative" ref={timeSeriesRef}>
        <TimeSeriesChart
          userId={userId}
          specialty={specialty}
          filters={filters}
          implicitFilters={implicitFilters}
          excludeType={excludeType}
        />
      </div>
    </div>
  );
}
