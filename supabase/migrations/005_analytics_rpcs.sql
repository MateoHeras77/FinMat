-- =============================================================================
-- Category trends over time (for multi-line comparison chart)
-- =============================================================================
CREATE OR REPLACE FUNCTION finmat_category_trends(
  p_user_id UUID,
  p_date_from DATE DEFAULT NULL,
  p_date_to DATE DEFAULT NULL,
  p_account_id UUID DEFAULT NULL
)
RETURNS TABLE (
  month TEXT,
  category_id UUID,
  category_name TEXT,
  category_color TEXT,
  total_amount NUMERIC(12,2)
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    TO_CHAR(t.date, 'YYYY-MM') AS month,
    t.category_id,
    c.name AS category_name,
    c.color AS category_color,
    SUM(t.amount) AS total_amount
  FROM finmat_transactions t
  LEFT JOIN finmat_categories c ON c.id = t.category_id
  WHERE t.user_id = p_user_id
    AND t.amount < 0
    AND (p_date_from IS NULL OR t.date >= p_date_from)
    AND (p_date_to IS NULL OR t.date <= p_date_to)
    AND (p_account_id IS NULL OR t.account_id = p_account_id)
  GROUP BY TO_CHAR(t.date, 'YYYY-MM'), t.category_id, c.name, c.color
  ORDER BY month ASC, total_amount ASC;
$$;

-- =============================================================================
-- Period-over-period comparison (two date ranges side by side)
-- =============================================================================
CREATE OR REPLACE FUNCTION finmat_period_comparison(
  p_user_id UUID,
  p_period1_from DATE,
  p_period1_to DATE,
  p_period2_from DATE,
  p_period2_to DATE,
  p_account_id UUID DEFAULT NULL
)
RETURNS TABLE (
  category_id UUID,
  category_name TEXT,
  category_color TEXT,
  period1_total NUMERIC(12,2),
  period2_total NUMERIC(12,2),
  diff_amount NUMERIC(12,2),
  diff_pct NUMERIC(5,1)
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  WITH p1 AS (
    SELECT
      t.category_id,
      SUM(t.amount) AS total
    FROM finmat_transactions t
    WHERE t.user_id = p_user_id
      AND t.amount < 0
      AND t.date >= p_period1_from
      AND t.date <= p_period1_to
      AND (p_account_id IS NULL OR t.account_id = p_account_id)
    GROUP BY t.category_id
  ),
  p2 AS (
    SELECT
      t.category_id,
      SUM(t.amount) AS total
    FROM finmat_transactions t
    WHERE t.user_id = p_user_id
      AND t.amount < 0
      AND t.date >= p_period2_from
      AND t.date <= p_period2_to
      AND (p_account_id IS NULL OR t.account_id = p_account_id)
    GROUP BY t.category_id
  ),
  combined AS (
    SELECT COALESCE(p1.category_id, p2.category_id) AS category_id,
           COALESCE(p1.total, 0) AS period1_total,
           COALESCE(p2.total, 0) AS period2_total
    FROM p1
    FULL OUTER JOIN p2 ON p1.category_id IS NOT DISTINCT FROM p2.category_id
  )
  SELECT
    cb.category_id,
    c.name AS category_name,
    c.color AS category_color,
    cb.period1_total,
    cb.period2_total,
    (cb.period2_total - cb.period1_total) AS diff_amount,
    ROUND(
      ((cb.period2_total - cb.period1_total) / NULLIF(ABS(cb.period1_total), 0)) * 100,
      1
    ) AS diff_pct
  FROM combined cb
  LEFT JOIN finmat_categories c ON c.id = cb.category_id
  ORDER BY diff_amount ASC;
$$;

-- =============================================================================
-- Category stats with sparkline data (per-category aggregates)
-- =============================================================================
CREATE OR REPLACE FUNCTION finmat_category_stats(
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
  avg_amount NUMERIC(12,2),
  transaction_count BIGINT,
  monthly_amounts NUMERIC(12,2)[]
)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  WITH monthly AS (
    SELECT
      t.category_id,
      TO_CHAR(t.date, 'YYYY-MM') AS month,
      SUM(t.amount) AS month_total,
      COUNT(*) AS month_count
    FROM finmat_transactions t
    WHERE t.user_id = p_user_id
      AND t.amount < 0
      AND (p_date_from IS NULL OR t.date >= p_date_from)
      AND (p_date_to IS NULL OR t.date <= p_date_to)
      AND (p_account_id IS NULL OR t.account_id = p_account_id)
    GROUP BY t.category_id, TO_CHAR(t.date, 'YYYY-MM')
  )
  SELECT
    m.category_id,
    c.name AS category_name,
    c.color AS category_color,
    SUM(m.month_total) AS total_amount,
    ROUND(AVG(m.month_total), 2) AS avg_amount,
    SUM(m.month_count)::BIGINT AS transaction_count,
    ARRAY_AGG(m.month_total ORDER BY m.month ASC) AS monthly_amounts
  FROM monthly m
  LEFT JOIN finmat_categories c ON c.id = m.category_id
  GROUP BY m.category_id, c.name, c.color
  ORDER BY total_amount ASC;
$$;
