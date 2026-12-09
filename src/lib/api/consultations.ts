import { supabase } from "@/supabase";
import type { PostgrestError } from "@supabase/supabase-js";
import type { ApiResponse } from "@/errors";
import type { Tables, TablesInsert, TablesUpdate } from "@/schema";
import {
  success,
  failure,
  handleError,
  AppError,
  ErrorMessages,
} from "@/errors";
import { normalizeToISODate } from "@/utils/utils";
import {
  getDefaultSpecialtyDetails,
  type SpecialtyDetails,
  PAGINATION_CONSTANTS,
  EXPORT_MAX_ROWS,
  CONSULTATION_LIMIT,
  type ConsultationsSortingField,
} from "@/constants";
import { checkRateLimit, clearRateLimitCache } from "@/lib/api/rate-limit";
import type { RateLimitOperation } from "@/lib/api/rate-limit";
import {
  calculateMetrics,
  getEmptyMetrics,
  type ConsultationMetrics,
} from "@/lib/api/consultation-metrics";
import {
  applyMGFFilters,
  type ConsultationsFilters,
} from "@/lib/api/consultation-filters";
export type { ConsultationMetrics } from "@/lib/api/consultation-metrics";
export type { ConsultationsFilters } from "@/lib/api/consultation-filters";
export { calculateMetrics, getEmptyMetrics };

export type Consultation = Tables<"consultations">;
export type ConsultationInsert = TablesInsert<"consultations">;
export type ConsultationUpdate = TablesUpdate<"consultations">;
export type ConsultationMGF = Tables<"consultations_mgf">;

async function ensureOperationAllowed(
  operation: RateLimitOperation
): Promise<AppError | null> {
  const result = await checkRateLimit(operation, undefined, { force: true });
  if (!result.success) {
    return result.error;
  }
  if (!result.data.allowed) {
    return new AppError(ErrorMessages.TOO_MANY_REQUESTS);
  }

  return null;
}

function successWithClear<T>(
  data: T,
  operation: RateLimitOperation
): ApiResponse<T> {
  clearRateLimitCache(operation);
  return success(data);
}

/**
 * Prepares complete details object for a consultation
 * Merges provided details with default specialty fields
 */
export function prepareConsultationDetails(
  specialtyCode: string,
  providedDetails: SpecialtyDetails
): SpecialtyDetails {
  const defaultDetails = getDefaultSpecialtyDetails(specialtyCode);
  return { ...defaultDetails, ...providedDetails };
}

export async function getConsultation(
  id: string
): Promise<ApiResponse<Consultation>> {
  const { data, error } = await supabase
    .from("consultations")
    .select("*")
    .eq("id", id)
    .single();

  if (error) return failure(error, "getConsultation");
  if (!data) {
    return failure(new AppError("Consulta não encontrada."), "getConsultation");
  }

  return success(data);
}

export async function createConsultation(
  consultation: ConsultationInsert
): Promise<ApiResponse<Consultation>> {
  const { data, error } = await supabase
    .from("consultations")
    .insert(consultation)
    .select()
    .single();

  if (error) return failure(error, "createConsultation");
  if (!data) {
    return failure(
      new AppError("Erro ao criar consulta."),
      "createConsultation"
    );
  }

  return success(data);
}

export async function updateConsultation(
  id: string,
  consultation: ConsultationUpdate
): Promise<ApiResponse<Consultation>> {
  const { data, error } = await supabase
    .from("consultations")
    .update(consultation)
    .eq("id", id)
    .select()
    .single();

  if (error) return failure(error, "updateConsultation");
  if (!data) {
    return failure(
      new AppError("Erro ao atualizar consulta."),
      "updateConsultation"
    );
  }

  return success(data);
}

export async function deleteConsultation(
  id: string
): Promise<ApiResponse<void>> {
  const { error } = await supabase.from("consultations").delete().eq("id", id);

  if (error) return failure(error, "deleteConsultation");
  return success();
}

type BulkDeleteRpcResult = { deleted: number } | { error: string };

export async function bulkDeleteConsultations(
  ids: string[]
): Promise<ApiResponse<{ deleted: number }>> {
  const { data, error } = await supabase.rpc("bulk_delete_with_rate_limit", {
    ids,
  });

  if (error) return failure(error, "bulkDeleteConsultations");

  const result = data as BulkDeleteRpcResult;
  if ("error" in result && result.error === "RATE_LIMIT_EXCEEDED") {
    return failure(
      new AppError(ErrorMessages.TOO_MANY_REQUESTS),
      "bulkDeleteConsultations"
    );
  }

  return success({ deleted: (result as { deleted: number }).deleted });
}

/**
 * Splits a batch by the remaining consultation quota per (user, specialty).
 * Rows beyond it are pushed to `errors` with the limit message; the rest are
 * returned with their original index. If the count fails or a row lacks
 * user/specialty, it is kept and the DB trigger decides.
 */
async function dropRowsOverLimit(
  consultations: ConsultationInsert[],
  errors: Array<{ index: number; error: string }>
): Promise<Array<{ row: ConsultationInsert; index: number }>> {
  const remaining = new Map<string, number | null>();
  const kept: Array<{ row: ConsultationInsert; index: number }> = [];

  for (const [index, row] of consultations.entries()) {
    if (!row.user_id || !row.specialty_id) {
      kept.push({ row, index });
      continue;
    }

    const key = `${row.user_id}|${row.specialty_id}`;
    if (!remaining.has(key)) {
      const { count, error } = await supabase
        .from("consultations")
        .select("id", { count: "exact", head: true })
        .eq("user_id", row.user_id)
        .eq("specialty_id", row.specialty_id);
      remaining.set(
        key,
        error || count === null
          ? null
          : Math.max(CONSULTATION_LIMIT - count, 0)
      );
    }

    const left = remaining.get(key) ?? null;
    if (left === null) {
      kept.push({ row, index });
    } else if (left > 0) {
      remaining.set(key, left - 1);
      kept.push({ row, index });
    } else {
      errors.push({ index, error: ErrorMessages.CONSULTATION_LIMIT });
    }
  }

  return kept;
}

export async function createConsultationsBatch(
  consultations: ConsultationInsert[]
): Promise<
  ApiResponse<{
    created: number;
    errors: Array<{ index: number; error: string }>;
  }>
> {
  const rateLimitError = await ensureOperationAllowed("import");
  if (rateLimitError) {
    return failure(rateLimitError, "createConsultationsBatch");
  }

  if (consultations.length === 0) {
    return success({ created: 0, errors: [] });
  }

  const errors: Array<{ index: number; error: string }> = [];

  // Pre-check the per-specialty cap so rows that cannot fit are reported at
  // once instead of failing a chunk and retrying row by row. The trigger stays
  // the authoritative guard (e.g. against concurrent inserts).
  const toInsert = await dropRowsOverLimit(consultations, errors);

  // Supabase supports batch insert, but we need to handle errors per row
  // We'll insert in chunks to avoid overwhelming the database
  const CHUNK_SIZE = 100;
  const chunks: Array<typeof toInsert> = [];
  for (let i = 0; i < toInsert.length; i += CHUNK_SIZE) {
    chunks.push(toInsert.slice(i, i + CHUNK_SIZE));
  }

  let totalCreated = 0;

  for (const chunk of chunks) {
    const { data, error } = await supabase
      .from("consultations")
      .insert(chunk.map((item) => item.row))
      .select();

    if (error) {
      // If batch insert fails, try inserting one by one to identify problematic rows
      for (const { row, index } of chunk) {
        const { error: singleError } = await supabase
          .from("consultations")
          .insert(row)
          .select()
          .single();

        if (singleError) {
          errors.push({
            index,
            // Map to the user-facing message (e.g. the consultation cap).
            error: handleError(singleError, "createConsultationsBatch")
              .userMessage,
          });
        } else {
          totalCreated++;
        }
      }
    } else {
      totalCreated += data?.length || 0;
    }
  }

  errors.sort((a, b) => a.index - b.index);
  return successWithClear({ created: totalCreated, errors }, "import");
}

/**
 * Fetches all consultations for a user in a given date range (inclusive).
 * Used by the import flow to detect duplicates by (date + process_number).
 */
export async function getUserConsultationsInDateRange(
  userId: string,
  dateFrom: string,
  dateTo: string
): Promise<ApiResponse<Consultation[]>> {
  const normalizedFrom = normalizeToISODate(dateFrom);
  const normalizedTo = normalizeToISODate(dateTo);

  const { data, error } = await supabase
    .from("consultations")
    .select("*")
    .eq("user_id", userId)
    .gte("date", normalizedFrom)
    .lte("date", normalizedTo);

  if (error) return failure(error, "getUserConsultationsInDateRange");
  return success(data || []);
}

/**
 * Fetches a single consultation by (user_id, date, process_number).
 * Returns null when no consultation exists for that key.
 */
export async function getConsultationByDateAndProcessNumber(params: {
  userId: string;
  date: string;
  processNumber: number;
}): Promise<ApiResponse<Consultation | null>> {
  const normalizedDate = normalizeToISODate(params.date);

  const { data, error } = await supabase
    .from("consultations")
    .select("*")
    .eq("user_id", params.userId)
    .eq("date", normalizedDate)
    .eq("process_number", params.processNumber)
    .limit(1);

  if (error) return failure(error, "getConsultationByDateAndProcessNumber");

  const consultation = Array.isArray(data) && data.length > 0 ? data[0] : null;
  return success(consultation);
}

// Generic sorting options for consultations (works for any specialty)
export interface ConsultationsSorting extends Record<string, unknown> {
  field: ConsultationsSortingField;
  order: "asc" | "desc";
}

// MGF-specific view queries
export async function getMGFConsultations(
  userId?: string,
  specialtyYear?: number,
  page: number = 1,
  pageSize: number = PAGINATION_CONSTANTS.CONSULTATIONS_PAGE_SIZE,
  filters?: ConsultationsFilters,
  sorting?: ConsultationsSorting
): Promise<
  ApiResponse<{ consultations: ConsultationMGF[]; totalCount: number }>
> {
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from("consultations_mgf")
    .select("*", { count: "exact" });

  // Apply user filter
  if (userId) {
    query = query.eq("user_id", userId);
  }

  // Apply specialty year filter
  if (specialtyYear !== undefined) {
    query = query.eq("specialty_year", specialtyYear);
  }

  // Apply additional filters
  if (filters) {
    query = applyMGFFilters(query, filters);
  }

  // Apply sorting (default to date descending)
  const sortField = sorting?.field || "date";
  const sortOrder = sorting?.order || "desc";

  // Map "age" to the computed "age_years" column so Postgres can sort and
  // paginate natively without a full table fetch + JavaScript in-memory sort.
  const dbSortField = sortField === "age" ? "age_years" : sortField;

  // Sort by favorites first (favorites at top), then by the selected field
  query = query
    .order("favorite", { ascending: false, nullsFirst: false })
    .order(dbSortField, { ascending: sortOrder === "asc" });

  // Apply pagination
  query = query.range(from, to);

  const { data, error, count } = await query;

  if (error) return failure(error, "getMGFConsultations");
  if (!data) return success({ consultations: [], totalCount: 0 });

  return success({
    consultations: data,
    totalCount: count || 0,
  });
}

export async function getMGFConsultationsForExport(
  userId: string,
  specialtyYear?: number,
  filters?: ConsultationsFilters,
  sorting?: ConsultationsSorting,
  maxRows: number = EXPORT_MAX_ROWS
): Promise<ApiResponse<ConsultationMGF[]>> {
  if (!userId) {
    return success([]);
  }

  const rateLimitError = await ensureOperationAllowed("export");
  if (rateLimitError) {
    return failure(rateLimitError, "getMGFConsultationsForExport");
  }

  const sortField = sorting?.field || "date";
  const sortOrder = sorting?.order || "desc";

  // Map "age" to the computed "age_years" column so Postgres can sort natively.
  const dbSortField = sortField === "age" ? "age_years" : sortField;

  // Paged because the API truncates responses at `max_rows`, which `.limit`
  // cannot raise; the trailing id order keeps pages stable on sort ties.
  const { data, error } = await fetchAllRows(() => {
    let query = supabase
      .from("consultations_mgf")
      .select("*")
      .eq("user_id", userId);

    if (specialtyYear !== undefined) {
      query = query.eq("specialty_year", specialtyYear);
    }

    if (filters) {
      query = applyMGFFilters(query, filters);
    }

    return query
      .order("favorite", { ascending: false, nullsFirst: false })
      .order(dbSortField, { ascending: sortOrder === "asc" })
      .order("id");
  }, maxRows);

  if (error) return failure(error, "getMGFConsultationsForExport");
  if (!data) return successWithClear([], "export");

  return successWithClear(data, "export");
}

// Fetch every row of a query. PostgREST truncates responses at the API's
// `max_rows` (1000 by default) without an error, so read in pages of that size
// until a short page. `buildQuery` must return a fresh, deterministically
// ordered query (id tiebreaker) so pages never overlap or skip rows.
const FETCH_PAGE_SIZE = 1000;

async function fetchAllRows<T>(
  buildQuery: () => {
    range: (
      from: number,
      to: number
    ) => PromiseLike<{ data: T[] | null; error: PostgrestError | null }>;
  },
  maxRows: number = Number.POSITIVE_INFINITY
): Promise<{ data: T[] | null; error: PostgrestError | null }> {
  const rows: T[] = [];
  while (rows.length < maxRows) {
    const from = rows.length;
    const to = from + Math.min(FETCH_PAGE_SIZE, maxRows - from) - 1;
    const { data, error } = await buildQuery().range(from, to);
    if (error) return { data: null, error };
    if (!data) return { data: rows.length ? rows : null, error: null };
    rows.push(...data);
    if (data.length < to - from + 1) break;
  }
  return { data: rows, error: null };
}

// Type for Supabase client that allows dynamic table/view names
type SupabaseWithDynamicFrom = typeof supabase & {
  from: (relation: string) => ReturnType<typeof supabase.from>;
};

// Fetch aggregated metrics for consultations
// Accepts ConsultationsFilters and converts year to specialtyYear internally
export async function getConsultationMetrics(
  userId: string,
  filters?: ConsultationsFilters,
  specialtyCode?: string,
  excludeType?: string
): Promise<ApiResponse<ConsultationMetrics>> {
  try {
    const rateLimitError = await ensureOperationAllowed("metrics");
    if (rateLimitError) {
      return failure(rateLimitError, "getConsultationMetrics");
    }

    // Build query with database-level filtering
    const viewName = specialtyCode
      ? `consultations_${specialtyCode}`
      : "consultations_mgf";

    // Use typed client that allows dynamic view names
    // Supabase types are strict but these views exist in the database
    const typedSupabase = supabase as SupabaseWithDynamicFrom;
    const { data, error } = await fetchAllRows(() =>
      applyMGFFilters(
        typedSupabase.from(viewName).select("*").eq("user_id", userId),
        filters ?? {},
        excludeType
      ).order("id")
    );

    if (error) return failure(error, "getConsultationMetrics");
    if (!data) return successWithClear(getEmptyMetrics(), "metrics");

    // Calculate metrics (data is already filtered at database level)
    const metrics = calculateMetrics(data as unknown as ConsultationMGF[]);
    return successWithClear(metrics, "metrics");
  } catch (error) {
    return failure(error as Error, "getConsultationMetrics");
  }
}

export interface TimeSeriesDataPoint {
  date: string; // YYYY-MM-DD format
  count: number;
}

/**
 * Fetch timeseries data aggregated by day for consultations.
 * This is optimized for chart display with date range filtering.
 */
export async function getConsultationTimeSeries(
  userId: string,
  filters?: ConsultationsFilters,
  specialtyCode?: string,
  excludeType?: string
): Promise<ApiResponse<TimeSeriesDataPoint[]>> {
  try {
    const rateLimitError = await ensureOperationAllowed("metrics");
    if (rateLimitError) {
      return failure(rateLimitError, "getConsultationTimeSeries");
    }

    // Build query with database-level filtering
    const viewName = specialtyCode
      ? `consultations_${specialtyCode}`
      : "consultations_mgf";

    // Use typed client that allows dynamic view names
    const typedSupabase = supabase as SupabaseWithDynamicFrom;
    const { data, error } = await fetchAllRows(() =>
      applyMGFFilters(
        typedSupabase.from(viewName).select("date").eq("user_id", userId),
        filters ?? {},
        excludeType
      ).order("id")
    );

    if (error) return failure(error, "getConsultationTimeSeries");
    if (!data) return successWithClear([], "metrics");

    // Aggregate by day
    const dayCounts = new Map<string, number>();
    (data as Array<{ date: string }>).forEach((c) => {
      if (c.date) {
        // Normalize date to YYYY-MM-DD format
        const dateStr = c.date.split("T")[0];
        dayCounts.set(dateStr, (dayCounts.get(dateStr) || 0) + 1);
      }
    });

    // Convert to array and sort by date
    const timeSeriesData: TimeSeriesDataPoint[] = Array.from(
      dayCounts.entries()
    )
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date));

    return successWithClear(timeSeriesData, "metrics");
  } catch (error) {
    return failure(error as Error, "getConsultationTimeSeries");
  }
}

