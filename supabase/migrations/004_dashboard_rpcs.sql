-- =============================================================================
-- Spending by category (for pie/bar charts)
-- =============================================================================
CREATE OR REPLACE FUNCTION finmat_spending_by_category(
  p_user_id UUID,
  p_date_from DATE DEFAULT NULL,
  p_date_to DATE DEFAULT NULL,
  p_account_id UUID DEFAULT NULL
)
RETURNS TABLE (
  category_id UUID,
  category_name TEXT,
  category_color TEXT,
  total_amount NUMERIC(12,2),
  transaction_count BIGINT
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    t.category_id,
    c.name AS category_name,
    c.color AS category_color,
    SUM(t.amount) AS total_amount,
    COUNT(*) AS transaction_count
  FROM finmat_transactions t
  LEFT JOIN finmat_categories c ON c.id = t.category_id
  WHERE t.user_id = p_user_id
    AND t.amount < 0  -- expenses only
    AND (p_date_from IS NULL OR t.date >= p_date_from)
    AND (p_date_to IS NULL OR t.date <= p_date_to)
    AND (p_account_id IS NULL OR t.account_id = p_account_id)
  GROUP BY t.category_id, c.name, c.color
  ORDER BY total_amount ASC;  -- most negative (highest spend) first
$$;

-- =============================================================================
-- Monthly income/expense summary (for line/bar charts)
-- =============================================================================
CREATE OR REPLACE FUNCTION finmat_monthly_summary(
  p_user_id UUID,
  p_date_from DATE DEFAULT NULL,
  p_date_to DATE DEFAULT NULL,
  p_account_id UUID DEFAULT NULL
)
RETURNS TABLE (
  month TEXT,
  total_income NUMERIC(12,2),
  total_expenses NUMERIC(12,2),
  net NUMERIC(12,2),
  transaction_count BIGINT
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    TO_CHAR(t.date, 'YYYY-MM') AS month,
    COALESCE(SUM(t.amount) FILTER (WHERE t.amount > 0), 0) AS total_income,
    COALESCE(SUM(t.amount) FILTER (WHERE t.amount < 0), 0) AS total_expenses,
    COALESCE(SUM(t.amount), 0) AS net,
    COUNT(*) AS transaction_count
  FROM finmat_transactions t
  WHERE t.user_id = p_user_id
    AND (p_date_from IS NULL OR t.date >= p_date_from)
    AND (p_date_to IS NULL OR t.date <= p_date_to)
    AND (p_account_id IS NULL OR t.account_id = p_account_id)
  GROUP BY TO_CHAR(t.date, 'YYYY-MM')
  ORDER BY month ASC;
$$;

-- =============================================================================
-- Top merchants by spend (for leaderboard/table)
-- =============================================================================
CREATE OR REPLACE FUNCTION finmat_top_merchants(
  p_user_id UUID,
  p_date_from DATE DEFAULT NULL,
  p_date_to DATE DEFAULT NULL,
  p_account_id UUID DEFAULT NULL,
  p_limit INT DEFAULT 10
)
RETURNS TABLE (
  description TEXT,
  total_amount NUMERIC(12,2),
  transaction_count BIGINT
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    t.description,
    SUM(t.amount) AS total_amount,
    COUNT(*) AS transaction_count
  FROM finmat_transactions t
  WHERE t.user_id = p_user_id
    AND t.amount < 0  -- expenses only
    AND (p_date_from IS NULL OR t.date >= p_date_from)
    AND (p_date_to IS NULL OR t.date <= p_date_to)
    AND (p_account_id IS NULL OR t.account_id = p_account_id)
  GROUP BY t.description
  ORDER BY total_amount ASC  -- most negative first
  LIMIT p_limit;
$$;

-- =============================================================================
-- Batch dedup hash check (avoids .in() URL length limit)
-- =============================================================================
CREATE OR REPLACE FUNCTION finmat_check_duplicate_hashes(
  p_user_id UUID,
  p_hashes TEXT[]
)
RETURNS TABLE (dedup_hash TEXT)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT t.dedup_hash
  FROM finmat_transactions t
  WHERE t.user_id = p_user_id
    AND t.dedup_hash = ANY(p_hashes);
$$;
