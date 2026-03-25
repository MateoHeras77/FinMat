-- =============================================================================
-- CRITICAL: Remove CVV column — must never be stored
-- =============================================================================
ALTER TABLE finmat_gift_cards DROP COLUMN IF EXISTS cvv;

-- =============================================================================
-- CRITICAL: Rename card_number → card_last_four, truncate existing data
-- =============================================================================
-- First, truncate existing values to last 4 digits
UPDATE finmat_gift_cards
  SET card_number = RIGHT(card_number, 4)
  WHERE card_number IS NOT NULL;

-- Rename the column
ALTER TABLE finmat_gift_cards RENAME COLUMN card_number TO card_last_four;

-- Add length constraint
ALTER TABLE finmat_gift_cards
  ADD CONSTRAINT chk_finmat_gift_cards_last_four
  CHECK (length(card_last_four) <= 4);
