import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { ChevronDown } from "lucide-react";
import { Collapsible } from "@radix-ui/react-collapsible";
import { CollapsibleTrigger } from "@radix-ui/react-collapsible";
import { CollapsibleContent } from "@radix-ui/react-collapsible";
import { MetricCard } from "../cards/metric-card";
import {
  getBooleanLabel,
  getBpControlLabel,
  getFieldLabel,
  getHtaOptionLabel,
  getDmOptionLabel,
  getHbA1cLabel,
  getImcLabel,
  getMedicationCountLabel,
  getSmGestationalAgeLabel,
  getSmOptionLabel,
  getSmSurveillanceLabel,
  mapEnabledFieldsToDataFields,
} from "../helpers";
import type { FilterUIConfig } from "@/components/filters/types";
import { createFilterConfig } from "@/components/filters/helpers";
import { METRICS_CONSULTATIONS_ENABLED_FIELDS } from "@/constants";
import type { ConsultationsFilters, MetricsTabProps } from "../helpers";
import { EmptyMetricsState } from "../empty-metrics-state";
import { MetricsToolbar } from "../metrics-toolbar";
import { BreakdownChart } from "../charts/breakdown-chart";
import { METRICS_INFO } from "../info-texts";
import { ICPC2CodeTable } from "../charts/icpc2-code-table";
import { ReferralMetrics } from "../charts/referral-metrics";

export function ConsultationsTab({
  specialty,
  filters,
  setFilter,
  metrics,
  hasActiveFilters,
  onExportExcel,
  isExportingExcel,
  isExportDisabled,
  onRefresh,
  isRefreshing,
}: MetricsTabProps) {
  // Get the data fields that correspond to enabled filter fields for this tab
  const enabledDataFields = useMemo(
    () => mapEnabledFieldsToDataFields(METRICS_CONSULTATIONS_ENABLED_FIELDS),
    []
  );

  // Create filterValues that only includes fields enabled for this tab
  const filterValues = useMemo(() => {
    const values: Record<string, unknown> = {};
    for (const field of enabledDataFields) {
      values[field] = filters[field as keyof typeof filters];
    }
    return values;
  }, [enabledDataFields, filters]);

  const filterConfig: FilterUIConfig = createFilterConfig({
    enabledFields: METRICS_CONSULTATIONS_ENABLED_FIELDS,
    badgeLocation: "outside",
    filterValues,
    setFilter,
    specialty,
  }) || {
    enabledFields: [],
    badgeLocation: "outside",
    filterValues: {} as ConsultationsFilters,
    filterSetters: {},
  };

  // If there are no consultations in the metrics data, show a single
  // empty state instead of rendering multiple empty charts/tables.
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
        {METRICS_INFO.unitScope}
      </p>

      <div className="grid gap-3 grid-cols-1 lg:grid-cols-2">
        <Collapsible className="lg:col-span-2" defaultOpen>
          <CollapsibleTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="flex w-full items-center justify-between"
            >
              <span>Detalhes da Consulta</span>
              <ChevronDown className="h-4 w-4 transition-transform data-[state=open]:rotate-180" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-2 grid gap-3 grid-cols-1 lg:grid-cols-2">
            <div className="relative">
              <BreakdownChart
                title="Tipo de Consulta"
                info={METRICS_INFO.unitTypeTotal}
                data={metrics.byType.map((item) => ({
                  label: item.label,
                  type: item.type,
                  value: item.count,
                }))}
              />
            </div>
            <div className="relative">
              <MetricCard
                title="Atendimento"
                info={METRICS_INFO.unitField("Atendimento")}
                data={metrics.byPresential}
                getKey={(item) => item.presential}
                getLabel={(key) =>
                  key === "true" ? "Presencial" : "Não presencial"
                }
                getHint={(key) =>
                  key === "false" ? "Inclui actos médicos" : undefined
                }
                getSubItems={(key) =>
                  key === "false"
                    ? [
                        {
                          key: "phone",
                          label: "Consultas Telefónicas",
                          tooltip:
                            "Inclui todas as tipologias, exceto actos médicos",
                          count: metrics.phoneConsultations,
                        },
                      ]
                    : []
                }
              />
            </div>
            <MetricCard
              title="Autonomia"
              info={METRICS_INFO.unitField("Autonomia")}
              data={metrics.byAutonomy}
              getKey={(item) => item.autonomy}
              getLabel={(key) => getFieldLabel("autonomy", key)}
            />
            <MetricCard
              title="Lista Própria"
              info={METRICS_INFO.unitField("Lista Própria")}
              data={metrics.byOwnList}
              getKey={(item) => item.ownList}
              getLabel={getBooleanLabel}
            />
          </CollapsibleContent>
        </Collapsible>
      </div>

      <div className="grid gap-3 grid-cols-1 lg:grid-cols-2">
        <Collapsible className="lg:col-span-2">
          <CollapsibleTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="flex w-full items-center justify-between"
            >
              <span>Caracterização do Utente</span>
              <ChevronDown className="h-4 w-4 transition-transform data-[state=open]:rotate-180" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-2 grid gap-3 grid-cols-1 lg:grid-cols-2">
            <MetricCard
              title="Tipologia de Família"
              info={METRICS_INFO.unitPatientField("Tipologia de Família")}
              data={metrics.byFamilyType}
              getKey={(item) => item.familyType}
              getLabel={(key) => getFieldLabel("family_type", key)}
            />
            <MetricCard
              title="Escolaridade"
              info={METRICS_INFO.unitPatientField("Escolaridade")}
              data={metrics.bySchoolLevel}
              getKey={(item) => item.schoolLevel}
              getLabel={(key) => getFieldLabel("school_level", key)}
            />
            <MetricCard
              title="Situação Profissional"
              info={METRICS_INFO.unitPatientField("Situação Profissional")}
              data={metrics.byProfessionalSituation}
              getKey={(item) => item.professionalSituation}
              getLabel={(key) => getFieldLabel("professional_situation", key)}
            />
          </CollapsibleContent>
        </Collapsible>
      </div>
      <div className="grid gap-3 grid-cols-1 lg:grid-cols-2">
        <Collapsible className="lg:col-span-2">
          <CollapsibleTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="flex w-full items-center justify-between"
            >
              <span>História Clínica</span>
              <ChevronDown className="h-4 w-4 transition-transform data-[state=open]:rotate-180" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-2 grid gap-3 grid-cols-1 lg:grid-cols-2">
            <MetricCard
              title="Fumadores"
              info={METRICS_INFO.unitPatientField("Fumadores")}
              data={metrics.bySmoker}
              getKey={(item) => item.smoker}
              getLabel={(key) => getFieldLabel("smoker", key)}
            />
            <MetricCard
              title="IMC"
              info={METRICS_INFO.unitImc}
              data={metrics.byImc}
              getKey={(item) => item.imc}
              getLabel={getImcLabel}
            />
            <MetricCard
              title="Rastreio Cancro Cólon e Recto"
              info={METRICS_INFO.unitScreening("Rastreio Cancro Cólon e Recto")}
              data={metrics.byColorectalScreening}
              getKey={(item) => item.colorectalScreening}
              getLabel={(key) => getFieldLabel("colorectal_screening", key)}
            />
            <MetricCard
              title="Rastreio Cancro da Mama"
              info={METRICS_INFO.unitScreening("Rastreio Cancro da Mama")}
              data={metrics.byBreastScreening}
              getKey={(item) => item.breastScreening}
              getLabel={(key) => getFieldLabel("breast_screening", key)}
            />
            <MetricCard
              title="PNV Cumprido"
              info={METRICS_INFO.unitPatientField("PNV Cumprido")}
              data={metrics.byVaccinationPlan}
              getKey={(item) => item.vaccinationPlan}
              getLabel={getBooleanLabel}
            />
            <MetricCard
              title="Álcool"
              info={METRICS_INFO.unitPatientField("Álcool")}
              data={metrics.byAlcohol}
              getKey={(item) => item.alcohol}
              getLabel={getBooleanLabel}
            />
            <MetricCard
              title="Drogas"
              info={METRICS_INFO.unitPatientField("Drogas")}
              data={metrics.byDrugs}
              getKey={(item) => item.drugs}
              getLabel={getBooleanLabel}
            />
          </CollapsibleContent>
        </Collapsible>
      </div>
      <div className="grid gap-3 grid-cols-1 lg:grid-cols-2">
        <Collapsible className="lg:col-span-2">
          <CollapsibleTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="flex w-full items-center justify-between"
            >
              <span>Planeamento Familiar</span>
              <ChevronDown className="h-4 w-4 transition-transform data-[state=open]:rotate-180" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-2 grid gap-3 grid-cols-1 lg:grid-cols-2">
            <MetricCard
              title="Contracetivos"
              info={METRICS_INFO.unitPatientField("Contracetivos")}
              data={metrics.byContraceptive}
              getKey={(item) => item.contraceptive}
              getLabel={(key) => getFieldLabel("contraceptive", key)}
            />
            <MetricCard
              title="Novos Contracetivos"
              info={METRICS_INFO.unitPatientField("Novos Contracetivos")}
              data={metrics.byNewContraceptive}
              getKey={(item) => item.newContraceptive}
              getLabel={(key) => getFieldLabel("new_contraceptive", key)}
            />
            <MetricCard
              title="Realização Citologia"
              info={METRICS_INFO.unitPatientField("Realização Citologia")}
              data={metrics.byCytologyDone}
              getKey={(item) => item.cytologyDone}
              getLabel={getBooleanLabel}
            />
            <MetricCard
              title="Citologia Actualizada"
              info={METRICS_INFO.unitPatientField("Citologia Actualizada")}
              data={metrics.byCytologyUpToDate}
              getKey={(item) => item.cytologyUpToDate}
              getLabel={(key) => getFieldLabel("cytology_up_to_date", key)}
            />
          </CollapsibleContent>
        </Collapsible>
      </div>
      <div className="grid gap-3 grid-cols-1 lg:grid-cols-2">
        <Collapsible className="lg:col-span-2">
          <CollapsibleTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="flex w-full items-center justify-between"
            >
              <span>Idosos ≥ 65</span>
              <ChevronDown className="h-4 w-4 transition-transform data-[state=open]:rotate-180" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-2 grid gap-3 grid-cols-1 lg:grid-cols-2">
            <MetricCard
              title="Grau Dependência Funcional"
              info={METRICS_INFO.unitPatientField("Grau Dependência Funcional")}
              data={metrics.byFunctionalDependency}
              getKey={(item) => item.functionalDependency}
              getLabel={(key) => getFieldLabel("functional_dependency", key)}
            />
            <MetricCard
              title="Contexto Habitacional"
              info={METRICS_INFO.unitPatientField("Contexto Habitacional")}
              data={metrics.byHousingContext}
              getKey={(item) => item.housingContext}
              getLabel={(key) => getFieldLabel("housing_context", key)}
            />
            <MetricCard
              title="Vulnerabilidade Social"
              info={METRICS_INFO.unitPatientField("Vulnerabilidade Social")}
              data={metrics.bySocialVulnerability}
              getKey={(item) => item.socialVulnerability}
              getLabel={(key) => getFieldLabel("social_vulnerability", key)}
            />
            <MetricCard
              title="Cuidador"
              info={METRICS_INFO.unitPatientField("Cuidador")}
              data={metrics.byCaregiver}
              getKey={(item) => item.caregiver}
              getLabel={(key) => getFieldLabel("caregiver", key)}
            />
            <MetricCard
              title="Polimedicação"
              info={METRICS_INFO.unitPatientField("Polimedicação")}
              data={metrics.byPolypharmacy}
              getKey={(item) => item.polypharmacy}
              getLabel={(key) => getFieldLabel("polypharmacy", key)}
            />
          </CollapsibleContent>
        </Collapsible>
      </div>
      <div className="grid grid-cols-1 gap-3">
        <Collapsible>
          <CollapsibleTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="flex w-full items-center justify-between"
            >
              <span>Hipertensão Arterial</span>
              <ChevronDown className="h-4 w-4 transition-transform data-[state=open]:rotate-180" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-2 grid gap-3 grid-cols-1 lg:grid-cols-2">
            <MetricCard
              title="Controlo Tensional"
              info={METRICS_INFO.unitHtaBp}
              data={metrics.byHtaBpControl}
              getKey={(item) => item.control}
              getLabel={getBpControlLabel}
            />
            <MetricCard
              title="Nº de Medicamentos"
              info={METRICS_INFO.unitHta("por número de medicamentos")}
              data={metrics.byHtaMedicationCount}
              getKey={(item) => item.bucket}
              getLabel={getMedicationCountLabel}
            />
            <MetricCard
              title="Medicamentos"
              info={METRICS_INFO.unitHta(
                "por medicamento (um utente pode tomar vários)"
              )}
              data={metrics.byHtaMedication}
              getKey={(item) => item.medication}
              getLabel={(key) => getHtaOptionLabel("medicamentos", key)}
            />
            <MetricCard
              title="Complicações"
              info={METRICS_INFO.unitHta(
                "por complicação (um utente pode ter várias)"
              )}
              data={metrics.byHtaComplication}
              getKey={(item) => item.complication}
              getLabel={(key) => getHtaOptionLabel("complicacoes", key)}
            />
          </CollapsibleContent>
        </Collapsible>
      </div>
      <div className="grid grid-cols-1 gap-3">
        <Collapsible>
          <CollapsibleTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="flex w-full items-center justify-between"
            >
              <span>Diabetes</span>
              <ChevronDown className="h-4 w-4 transition-transform data-[state=open]:rotate-180" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-2 grid gap-3 grid-cols-1 lg:grid-cols-2">
            <MetricCard
              title="HbA1c"
              info={METRICS_INFO.unitDmHbA1c}
              data={metrics.byDmHbA1c}
              getKey={(item) => item.bucket}
              getLabel={getHbA1cLabel}
            />
            <MetricCard
              title="Nº de Medicamentos"
              info={METRICS_INFO.unitDm("por número de medicamentos")}
              data={metrics.byDmMedicationCount}
              getKey={(item) => item.bucket}
              getLabel={getMedicationCountLabel}
            />
            <MetricCard
              title="Medicamentos"
              info={METRICS_INFO.unitDm(
                "por medicamento (um utente pode tomar vários)"
              )}
              data={metrics.byDmMedication}
              getKey={(item) => item.medication}
              getLabel={(key) => getDmOptionLabel("medicamentos", key)}
            />
            <MetricCard
              title="Complicações"
              info={METRICS_INFO.unitDm(
                "por complicação (um utente pode ter várias)"
              )}
              data={metrics.byDmComplication}
              getKey={(item) => item.complication}
              getLabel={(key) => getDmOptionLabel("complicacoes", key)}
            />
          </CollapsibleContent>
        </Collapsible>
      </div>
      <div className="grid grid-cols-1 gap-3">
        <Collapsible>
          <CollapsibleTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="flex w-full items-center justify-between"
            >
              <span>Saúde Materna</span>
              <ChevronDown className="h-4 w-4 transition-transform data-[state=open]:rotate-180" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-2 grid gap-3 grid-cols-1 lg:grid-cols-2">
            <MetricCard
              title="Trimestre"
              info={METRICS_INFO.unitSm("por trimestre")}
              data={metrics.bySmTrimester}
              getKey={(item) => item.trimester}
              getLabel={(key) => getSmOptionLabel("trimestre", key)}
            />
            <MetricCard
              title="IG na 1ª Consulta"
              info={METRICS_INFO.unitSm(
                "por idade gestacional na 1ª consulta (≤ 12+6 ou ≥ 13+0 semanas)"
              )}
              data={metrics.bySmGestationalAge}
              getKey={(item) => item.bucket}
              getLabel={getSmGestationalAgeLabel}
            />
            <MetricCard
              title="Nº Consultas Vigilância"
              info={METRICS_INFO.unitSm(
                "por número de consultas de vigilância (0, 1–3, 4–5, 6 ou mais)"
              )}
              data={metrics.bySmSurveillance}
              getKey={(item) => item.bucket}
              getLabel={getSmSurveillanceLabel}
            />
            <MetricCard
              title="Gravidez Planeada"
              info={METRICS_INFO.unitSm("por gravidez planeada")}
              data={metrics.bySmPlannedPregnancy}
              getKey={(item) => item.value}
              getLabel={(key) => getSmOptionLabel("gravidez_planeada", key)}
            />
            <MetricCard
              title="Consulta Pré-Concepcional"
              info={METRICS_INFO.unitSm("por consulta pré-concepcional")}
              data={metrics.bySmPreconceptionConsult}
              getKey={(item) => item.value}
              getLabel={(key) =>
                getSmOptionLabel("consulta_pre_concepcional", key)
              }
            />
            <MetricCard
              title="Gravidez de Alto Risco"
              info={METRICS_INFO.unitSm("por gravidez de alto risco")}
              data={metrics.bySmHighRisk}
              getKey={(item) => item.value}
              getLabel={(key) => getSmOptionLabel("alto_risco", key)}
            />
          </CollapsibleContent>
        </Collapsible>
      </div>
      <div className="grid grid-cols-1 gap-3">
        <Collapsible>
          <CollapsibleTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="flex w-full items-center justify-between"
            >
              <span>Referenciações</span>
              <ChevronDown className="h-4 w-4 transition-transform data-[state=open]:rotate-180" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-2">
            <ReferralMetrics
              data={metrics.byReferral}
              info={METRICS_INFO.referrals}
            />
          </CollapsibleContent>
        </Collapsible>
      </div>
      <div className="grid grid-cols-1 gap-3">
        <Collapsible>
          <CollapsibleTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="flex w-full items-center justify-between"
            >
              <span>Diagnósticos</span>
              <ChevronDown className="h-4 w-4 transition-transform data-[state=open]:rotate-180" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-2">
            <ICPC2CodeTable
              title="Códigos ICPC-2 de diagnóstico"
              info={METRICS_INFO.icpc2}
              data={metrics.byDiagnosis.filter((item) => item.count > 0)}
            />
          </CollapsibleContent>
        </Collapsible>
      </div>
      <div className="grid grid-cols-1 gap-3">
        <Collapsible>
          <CollapsibleTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="flex w-full items-center justify-between"
            >
              <span>Problemas</span>
              <ChevronDown className="h-4 w-4 transition-transform data-[state=open]:rotate-180" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-2">
            <ICPC2CodeTable
              title="Códigos ICPC-2 de problemas"
              info={METRICS_INFO.icpc2}
              data={metrics.byProblems.filter((item) => item.count > 0)}
            />
          </CollapsibleContent>
        </Collapsible>
      </div>
      <div className="grid grid-cols-1 gap-3">
        <Collapsible>
          <CollapsibleTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              className="flex w-full items-center justify-between"
            >
              <span>Novos Diagnósticos</span>
              <ChevronDown className="h-4 w-4 transition-transform data-[state=open]:rotate-180" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-2">
            <ICPC2CodeTable
              title="Códigos ICPC-2 de novos diagnósticos"
              info={METRICS_INFO.icpc2}
              data={metrics.byNewDiagnosis.filter((item) => item.count > 0)}
            />
          </CollapsibleContent>
        </Collapsible>
      </div>
    </div>
  );
}
