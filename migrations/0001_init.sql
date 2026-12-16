-- REFERRAL.EXE: visit log, the keeper's saved wording, and the keeper's own log.
-- Apply with:  npx wrangler d1 migrations apply referral-exe --remote
-- All times are milliseconds since 1970 (UTC). No IP address is ever stored.

-- one row per browser (a random id made in the visitor's browser, kept in localStorage, no cookie)
CREATE TABLE IF NOT EXISTS visitors (
  id         TEXT PRIMARY KEY,
  first_seen INTEGER NOT NULL,
  last_seen  INTEGER NOT NULL,
  visits     INTEGER NOT NULL DEFAULT 0,
  city       TEXT,          -- approximate, from Cloudflare's own request data
  region     TEXT,
  country    TEXT,          -- two letters
  note       TEXT           -- the keeper's private note ("recruiter from X")
);

-- one row per page load
CREATE TABLE IF NOT EXISTS visits (
  id            TEXT PRIMARY KEY,
  visitor_id    TEXT NOT NULL,
  started_at    INTEGER NOT NULL,
  last_at       INTEGER NOT NULL,
  day           TEXT NOT NULL,                 -- YYYY-MM-DD in the keeper's time zone (ADMIN_TZ)
  city          TEXT,
  region        TEXT,
  country       TEXT,
  device        TEXT,                          -- phone, tablet or desktop
  referrer      TEXT,                          -- host of the linking page only
  came_back     INTEGER NOT NULL DEFAULT 0,    -- 1 = this browser had visited before
  falls         INTEGER NOT NULL DEFAULT 1,    -- how many times the disk fell (1 + "fall again" presses)
  questions     INTEGER NOT NULL DEFAULT 0,    -- questions asked, all falls together
  oracle        INTEGER NOT NULL DEFAULT 0,    -- 1 = asked every question and reached oracle mode
  oracle_taps   INTEGER NOT NULL DEFAULT 0,
  landed        INTEGER NOT NULL DEFAULT 0,    -- times the disk reached the ground (the end)
  landed_all    INTEGER NOT NULL DEFAULT 0,    -- of those, times with nothing left unasked
  unasked_last  INTEGER,                       -- questions left unasked at the last landing
  resume_clicks INTEGER NOT NULL DEFAULT 0,
  events        INTEGER NOT NULL DEFAULT 0     -- capped, so one browser cannot fill the table
);
CREATE INDEX IF NOT EXISTS idx_visits_day     ON visits (day);
CREATE INDEX IF NOT EXISTS idx_visits_started ON visits (started_at);
CREATE INDEX IF NOT EXISTS idx_visits_visitor ON visits (visitor_id, started_at);

-- the step by step log of each visit (the timeline in the keeper's page)
CREATE TABLE IF NOT EXISTS events (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  visit_id TEXT NOT NULL,
  at       INTEGER NOT NULL,
  kind     TEXT NOT NULL,       -- open, ask, oracle, tap, land, again, resume
  detail   TEXT                 -- a question id, or the number left unasked at a landing
);
CREATE INDEX IF NOT EXISTS idx_events_visit ON events (visit_id, id);
CREATE INDEX IF NOT EXISTS idx_events_kind  ON events (kind, at);

-- the keeper's saved wording (one row). Empty means: use the words built into content.js
CREATE TABLE IF NOT EXISTS content (
  id         INTEGER PRIMARY KEY CHECK (id = 1),
  json       TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  updated_by TEXT
);

-- every saved version, so a bad edit can be undone (the newest 40 are kept)
CREATE TABLE IF NOT EXISTS content_versions (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  at   INTEGER NOT NULL,
  who  TEXT,
  note TEXT,
  json TEXT NOT NULL
);

-- what the keeper did
CREATE TABLE IF NOT EXISTS admin_log (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  at     INTEGER NOT NULL,
  who    TEXT,
  action TEXT NOT NULL,
  detail TEXT
);
