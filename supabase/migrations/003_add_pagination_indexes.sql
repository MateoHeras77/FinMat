-- Index for paginated transaction queries sorted by date (most common access pattern)
CREATE INDEX idx_finmat_transactions_user_date
  ON finmat_transactions(user_id, date DESC);

-- Index for description search via ILIKE
CREATE INDEX idx_finmat_transactions_description_trgm
  ON finmat_transactions USING gin (description gin_trgm_ops);

-- Enable the pg_trgm extension (required for gin_trgm_ops)
CREATE EXTENSION IF NOT EXISTS pg_trgm;
