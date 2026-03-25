-- FinMat Initial Schema
-- All tables prefixed with finmat_ to coexist with other tables in the project

-- =============================================================================
-- ACCOUNTS
-- =============================================================================
CREATE TABLE finmat_accounts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  institution TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK (account_type IN ('chequing', 'savings', 'investment', 'rrsp', 'tfsa')),
  account_number TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE finmat_accounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own accounts"
  ON finmat_accounts FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own accounts"
  ON finmat_accounts FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own accounts"
  ON finmat_accounts FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own accounts"
  ON finmat_accounts FOR DELETE
  USING (auth.uid() = user_id);

-- =============================================================================
-- CATEGORIES
-- =============================================================================
CREATE TABLE finmat_categories (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (user_id, name)
);

ALTER TABLE finmat_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own categories"
  ON finmat_categories FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own categories"
  ON finmat_categories FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own categories"
  ON finmat_categories FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own categories"
  ON finmat_categories FOR DELETE
  USING (auth.uid() = user_id);

-- =============================================================================
-- TRANSACTIONS
-- =============================================================================
CREATE TABLE finmat_transactions (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES finmat_accounts(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  description TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL,
  balance NUMERIC(12,2),
  category_id UUID REFERENCES finmat_categories(id) ON DELETE SET NULL,
  dedup_hash TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_finmat_transactions_account_date ON finmat_transactions(account_id, date);
CREATE INDEX idx_finmat_transactions_category ON finmat_transactions(category_id);
CREATE INDEX idx_finmat_transactions_dedup ON finmat_transactions(dedup_hash);

ALTER TABLE finmat_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own transactions"
  ON finmat_transactions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own transactions"
  ON finmat_transactions FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own transactions"
  ON finmat_transactions FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own transactions"
  ON finmat_transactions FOR DELETE
  USING (auth.uid() = user_id);

-- =============================================================================
-- CATEGORY RULES (auto-suggestions)
-- =============================================================================
CREATE TABLE finmat_category_rules (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pattern TEXT NOT NULL,
  category_id UUID NOT NULL REFERENCES finmat_categories(id) ON DELETE CASCADE,
  priority INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE finmat_category_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own category rules"
  ON finmat_category_rules FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own category rules"
  ON finmat_category_rules FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own category rules"
  ON finmat_category_rules FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own category rules"
  ON finmat_category_rules FOR DELETE
  USING (auth.uid() = user_id);
