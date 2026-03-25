-- Add UNIQUE constraint on category_rules to prevent duplicate rules
ALTER TABLE finmat_category_rules
  ADD CONSTRAINT uq_finmat_category_rules_user_pattern_category
  UNIQUE (user_id, pattern, category_id);

-- Add index on category_rules(user_id) for RLS policy performance
CREATE INDEX idx_finmat_category_rules_user
  ON finmat_category_rules(user_id);

-- Drop redundant index — UNIQUE constraint on dedup_hash already creates one
DROP INDEX IF EXISTS idx_finmat_transactions_dedup;
