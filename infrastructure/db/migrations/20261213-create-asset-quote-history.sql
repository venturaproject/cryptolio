CREATE TABLE IF NOT EXISTS asset_quote_history (
  symbol VARCHAR(12) NOT NULL,
  captured_at TIMESTAMPTZ NOT NULL,
  price_eur NUMERIC(24, 10) NOT NULL CHECK (price_eur > 0),
  PRIMARY KEY (symbol, captured_at)
);

CREATE INDEX IF NOT EXISTS asset_quote_history_symbol_captured_at_idx
  ON asset_quote_history (symbol, captured_at);
