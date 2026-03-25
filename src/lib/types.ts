export type AccountType = "chequing" | "savings" | "investment" | "rrsp" | "tfsa" | "gift-card";

export interface Account {
  id: string;
  user_id: string;
  name: string;
  institution: string;
  account_type: AccountType;
  account_number: string | null;
  created_at: string;
}

export interface Category {
  id: string;
  user_id: string;
  name: string;
  color: string | null;
  created_at: string;
}

export interface Transaction {
  id: string;
  user_id: string;
  account_id: string;
  date: string;
  description: string;
  amount: number;
  balance: number | null;
  category_id: string | null;
  dedup_hash: string;
  created_at: string;
}

export interface CategoryRule {
  id: string;
  user_id: string;
  pattern: string;
  category_id: string;
  priority: number;
  created_at: string;
}

export interface GiftCard {
  id: string;
  user_id: string;
  account_id: string;
  card_last_four: string | null;
  expiry_date: string | null;
  initial_balance: number;
  current_balance: number | null;
  is_active: boolean;
  created_at: string;
}

// Pagination types
export interface TransactionFilters {
  page?: number;
  pageSize?: number;
  accountId?: string;
  categoryId?: string;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface PaginatedResult<T> {
  data: T[];
  count: number;
}

// Dashboard RPC return types
export interface SpendingByCategory {
  category_id: string | null;
  category_name: string | null;
  category_color: string | null;
  total_amount: number;
  transaction_count: number;
}

export interface MonthlySummary {
  month: string;
  total_income: number;
  total_expenses: number;
  net: number;
  transaction_count: number;
}

export interface TopMerchant {
  description: string;
  total_amount: number;
  transaction_count: number;
}

// Analytics RPC return types
export interface CategoryTrend {
  month: string;
  category_id: string | null;
  category_name: string | null;
  category_color: string | null;
  total_amount: number;
}

export interface PeriodComparison {
  category_id: string | null;
  category_name: string | null;
  category_color: string | null;
  period1_total: number;
  period2_total: number;
  diff_amount: number;
  diff_pct: number | null;
}

export interface CategoryStats {
  category_id: string | null;
  category_name: string | null;
  category_color: string | null;
  total_amount: number;
  avg_amount: number;
  transaction_count: number;
  monthly_amounts: number[];
}

// CSV parsing types
export interface ParsedRow {
  date: string;
  description: string;
  amount: number;
  balance: number;
  suggestedCategoryId?: string;
  dedupHash?: string;
  isDuplicate?: boolean;
  categoryId?: string | null;
}
