import { SupabaseClient } from "@supabase/supabase-js";
import type {
  Transaction,
  TransactionFilters,
  PaginatedResult,
} from "../types";

const DEFAULT_PAGE_SIZE = 50;

/**
 * Fetch paginated, filtered transactions for the current user.
 * RLS ensures only the user's own transactions are returned.
 */
export async function getTransactions(
  supabase: SupabaseClient,
  filters: TransactionFilters = {}
): Promise<PaginatedResult<Transaction>> {
  const {
    page = 1,
    pageSize = DEFAULT_PAGE_SIZE,
    accountId,
    categoryId,
    search,
    dateFrom,
    dateTo,
  } = filters;

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = supabase
    .from("finmat_transactions")
    .select("*", { count: "exact" })
    .order("date", { ascending: false })
    .range(from, to);

  if (accountId) {
    query = query.eq("account_id", accountId);
  }

  if (categoryId) {
    query = query.eq("category_id", categoryId);
  }

  if (search) {
    query = query.ilike("description", `%${search}%`);
  }

  if (dateFrom) {
    query = query.gte("date", dateFrom);
  }

  if (dateTo) {
    query = query.lte("date", dateTo);
  }

  const { data, count, error } = await query;

  if (error) {
    throw new Error(`Failed to fetch transactions: ${error.message}`);
  }

  return {
    data: (data as Transaction[]) ?? [],
    count: count ?? 0,
  };
}
