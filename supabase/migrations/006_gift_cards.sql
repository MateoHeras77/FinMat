-- =============================================================================
-- Add 'gift-card' to account_type CHECK constraint
-- =============================================================================
ALTER TABLE finmat_accounts
  DROP CONSTRAINT finmat_accounts_account_type_check,
  ADD CONSTRAINT finmat_accounts_account_type_check
  CHECK (account_type IN ('chequing', 'savings', 'investment', 'rrsp', 'tfsa', 'gift-card'));

-- =============================================================================
-- Gift card metadata (1:1 with finmat_accounts)
-- =============================================================================
CREATE TABLE finmat_gift_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  account_id UUID REFERENCES finmat_accounts(id) ON DELETE CASCADE NOT NULL UNIQUE,
  card_number TEXT,
  expiry_date TEXT,  -- MM/YY
  cvv TEXT,
  initial_balance NUMERIC(12,2) NOT NULL DEFAULT 0,
  current_balance NUMERIC(12,2),
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_finmat_gift_cards_user ON finmat_gift_cards(user_id);
CREATE INDEX idx_finmat_gift_cards_account ON finmat_gift_cards(account_id);

-- =============================================================================
-- RLS
-- =============================================================================
ALTER TABLE finmat_gift_cards ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own gift cards"
  ON finmat_gift_cards FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own gift cards"
  ON finmat_gift_cards FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own gift cards"
  ON finmat_gift_cards FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own gift cards"
  ON finmat_gift_cards FOR DELETE
  USING (auth.uid() = user_id);
