-- REFERRAL.EXE: small keeper settings (for now, the visit log on/off switch).
-- Apply with:  npx wrangler d1 migrations apply referral-exe --remote
CREATE TABLE IF NOT EXISTS settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at INTEGER,
  updated_by TEXT
);
