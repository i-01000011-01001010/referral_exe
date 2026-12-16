-- REFERRAL.EXE: share links. A short code the keeper hands out with a company name, so the disk can say the company's name.
-- Apply with:  npx wrangler d1 migrations apply referral-exe --remote

CREATE TABLE IF NOT EXISTS shares (
  code       TEXT PRIMARY KEY,               -- five characters, lower case letters and digits without the look-alikes
  company    TEXT NOT NULL,                  -- what the keeper typed; shown by the disk in the share-only lines
  created_at INTEGER NOT NULL,
  created_by TEXT,
  revoked    INTEGER NOT NULL DEFAULT 0      -- 1 = the link quietly opens the plain site instead
);

-- which share link a visit came in through (null for plain visits)
ALTER TABLE visits ADD COLUMN share_code TEXT;
CREATE INDEX IF NOT EXISTS idx_visits_share ON visits (share_code);
