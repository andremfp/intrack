/**
 * Explanations shown in info tooltips on the metrics pages, so users can see
 * which consultations feed each number. Keep in sync with the queries in
 * `getConsultationMetrics` and the filters applied in `MetricsDashboard`.
 */
export const METRICS_INFO = {
  // Geral tab: location is not filtered explicitly, but only consultations in
  // the unit carry a type, so excluding type "AM" leaves unit consultations only.
  generalScope:
    "Consultas na Unidade de Saúde, sem Acto Médico (AM), segundo os filtros ativos.",
  generalConsultations:
    "Conta todas as consultas, incluindo as repetidas do mesmo NOC.",
  generalPatients:
    "Utentes (NOC): cada NOC conta uma só vez, com o sexo da sua consulta mais recente no período. Utentes sem sexo contam no total mas não numa fatia.",
  generalAge:
    "Faixa etária dos utentes (NOC), com a idade da consulta mais recente de cada NOC no período. A idade média considera apenas utentes com idade e unidade de idade registadas.",
  generalTimeSeries: "Número de consultas por dia.",
  // Unidade de Saúde tab: the scope is stated once under the toolbar, so the
  // tooltips below only describe what each card counts.
  unitScope:
    "Consultas na Unidade de Saúde, incluindo Acto Médico (AM), segundo os filtros ativos.",
  unitTypeTotal:
    "Soma das consultas com tipologia registada. Por isso pode ser superior ao total da página Geral, que exclui AM.",
  unitField: (field: string) =>
    `Consultas com registo de “${field}”. Consultas sem este campo não aparecem.`,
  // Patient-level cards: deduped by NOC (see latestPerNoc). Tooltips use
  // "• " lines for lists; InfoTooltip keeps the line breaks.
  unitPatientField: (field: string) =>
    `Utentes (NOC) com registo de “${field}”.\n• Usa a consulta mais recente de cada NOC no período\n• Cada NOC conta uma só vez`,
  unitImc:
    "Utentes (NOC) com IMC registado, por classe da OMS.\n• Usa a consulta mais recente de cada NOC no período\n• Cada NOC conta uma só vez",
  unitScreening: (field: string) =>
    `Utentes (NOC) dos 40 aos 76 anos com registo de “${field}”.\n• Usa a consulta mais recente de cada NOC no período\n• Cada NOC conta uma só vez`,
  // HTA cards: deduped by NOC over consultations with HTA history
  // (Hipertensão Arterial, Saúde do Adulto and Diabetes).
  unitHta: (what: string) =>
    `Utentes (NOC) ${what}.\n• Usa a consulta mais recente de cada NOC com historial de HTA no período\n• Cada NOC conta uma só vez\n• NOC sem este registo não aparecem`,
  unitHtaBp:
    "Utentes (NOC) por tensão arterial.\n• Controlada: PAS ≤ 120 e PAD ≤ 70\n• Não controlada: PAS ≥ 140 ou PAD ≥ 90\n• Elevada: nos restantes casos\n• Com apenas um valor registado, usa esse valor\n• Usa a consulta mais recente de cada NOC com historial de HTA no período; cada NOC conta uma só vez",
  unitHtaMedicationCount:
    "Utentes (NOC) por número de medicamentos de HTA.\n• NOC sem medicação não contam: sem medicação não há tratamento de HTA\n• Usa a consulta mais recente de cada NOC com historial de HTA no período\n• Cada NOC conta uma só vez",
  // Diabetes cards: deduped by NOC over consultations with diabetes data.
  unitDm: (what: string) =>
    `Utentes (NOC) ${what}.\n• Usa a consulta mais recente de cada NOC com dados de Diabetes no período\n• Cada NOC conta uma só vez\n• NOC sem este registo não aparecem`,
  unitDmHbA1c:
    "Utentes (NOC) por classe de HbA1c.\n• ≤ 6,5%\n• > 6,5% a ≤ 8%\n• > 8%\n• Usa a consulta mais recente de cada NOC com dados de Diabetes no período; cada NOC conta uma só vez\n• NOC sem HbA1c não aparecem",
  // Saúde Materna cards: deduped by NOC over consultations with SM history,
  // except the trimester, which counts consultations.
  unitSm: (what: string) =>
    `Utentes (NOC) ${what}.\n• Usa a consulta mais recente de cada NOC com historial de Saúde Materna no período\n• Cada NOC conta uma só vez\n• NOC sem este registo não aparecem`,
  unitSmConsultations: (field: string) =>
    `Consultas de Saúde Materna com registo de “${field}”.\n• Conta todas as consultas, incluindo as repetidas do mesmo NOC\n• Consultas sem este campo não aparecem`,
  referrals:
    "Conta cada referenciação registada. Uma consulta pode ter várias, por isso o total pode exceder o número de consultas.",
  icpc2:
    "Conta as ocorrências de cada código ICPC-2. Uma consulta pode ter vários códigos, por isso a soma pode exceder o número de consultas.",
} as const;
