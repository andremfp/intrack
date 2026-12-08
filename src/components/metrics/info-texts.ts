/**
 * Explanations shown in info tooltips on the metrics pages, so users can see
 * which consultations feed each number. Keep in sync with the queries in
 * `getConsultationMetrics` and the filters applied in `MetricsDashboard`.
 */
export const METRICS_INFO = {
  // Geral tab: location is not filtered explicitly, but only consultations in
  // the unit carry a type, so excluding type "AM" leaves unit consultations only.
  generalConsultations:
    "Número de consultas na Unidade de Saúde, sem Acto Médico (AM), que respeitam os filtros ativos. Conta todas as consultas, incluindo as repetidas do mesmo NOC.",
  generalPatients:
    "Utentes (NOC) com consultas na Unidade de Saúde, sem Acto Médico (AM), dentro dos filtros ativos. Cada NOC conta uma só vez, com o sexo da sua consulta mais recente no período; utentes sem sexo contam no total mas não numa fatia.",
  generalAge:
    "Distribuição por faixa etária dos utentes (NOC), sem Acto Médico (AM), com a idade da consulta mais recente de cada NOC no período. A idade média considera apenas utentes com idade e unidade de idade registadas.",
  generalTimeSeries:
    "Número de consultas por dia (Unidade de Saúde, sem Acto Médico), segundo os filtros ativos.",
  // Unidade de Saúde tab
  unitTypeTotal:
    "Soma das consultas na Unidade de Saúde com tipologia registada, incluindo Acto Médico (AM), segundo os filtros ativos. Por isso pode ser superior ao total da página Geral.",
  unitField:
    "Consultas na Unidade de Saúde (incluindo AM) com este campo preenchido, segundo os filtros ativos. Consultas sem valor não aparecem.",
  // Patient-level cards: deduped by NOC (see latestPerNoc).
  unitPatientField:
    "Utentes (NOC) com este campo preenchido na sua consulta mais recente na Unidade de Saúde (incluindo AM), dentro dos filtros ativos. Cada NOC conta uma só vez.",
  referrals:
    "Conta cada referenciação registada nas consultas da Unidade de Saúde (incluindo AM). Uma consulta pode ter várias, por isso o total pode exceder o número de consultas.",
  icpc2:
    "Conta as ocorrências de cada código ICPC-2 nas consultas da Unidade de Saúde (incluindo AM). Uma consulta pode ter vários códigos, por isso a soma pode exceder o número de consultas.",
} as const;
