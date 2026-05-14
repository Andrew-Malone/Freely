-- Freely.email — PostgreSQL schema
-- Run with: psql -d freelydb -f schema.sql

-- ──────────────────────────────────────────
-- Users
-- ──────────────────────────────────────────
CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT UNIQUE NOT NULL,
  name          TEXT,
  avatar_url    TEXT,
  created_at    TIMESTAMPTZ DEFAULT now()
);

-- ──────────────────────────────────────────
-- Business context (1:1 with user for MVP)
-- ──────────────────────────────────────────
CREATE TABLE business_context (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          UUID UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  company_name     TEXT NOT NULL,
  description      TEXT,        -- "What does your business do?"
  tone             TEXT DEFAULT 'professional-warm',
                                -- professional-warm | casual | formal | concise
  faq              TEXT,        -- Free-form FAQ / policies text
  hours_timezone   TEXT DEFAULT 'America/New_York',
  hours_days       JSONB DEFAULT '{"mon":true,"tue":true,"wed":true,"thu":true,"fri":true,"sat":false,"sun":false}',
  hours_start      TIME DEFAULT '09:00',
  hours_end        TIME DEFAULT '17:00',
  onboarding_done  BOOLEAN DEFAULT false,
  updated_at       TIMESTAMPTZ DEFAULT now()
);

-- ──────────────────────────────────────────
-- Gmail connections (OAuth tokens)
-- ──────────────────────────────────────────
CREATE TABLE gmail_connections (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  gmail_address     TEXT NOT NULL,
  access_token      TEXT NOT NULL,    -- encrypted at rest
  refresh_token     TEXT NOT NULL,    -- encrypted at rest
  token_expires_at  TIMESTAMPTZ,
  history_id        TEXT,             -- Gmail history ID for incremental sync
  watch_expiry      TIMESTAMPTZ,      -- Gmail push notification expiry
  created_at        TIMESTAMPTZ DEFAULT now(),
  updated_at        TIMESTAMPTZ DEFAULT now()
);

-- ──────────────────────────────────────────
-- Emails (synced from Gmail)
-- ──────────────────────────────────────────
CREATE TYPE email_category AS ENUM ('inbox', 'skipped');
CREATE TYPE draft_status AS ENUM ('pending', 'ready', 'missing_info', 'review_carefully', 'skipped');

CREATE TABLE emails (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID REFERENCES users(id) ON DELETE CASCADE,
  gmail_message_id  TEXT NOT NULL,
  gmail_thread_id   TEXT NOT NULL,
  gmail_history_id  TEXT,
  subject         TEXT,
  from_name       TEXT,
  from_email      TEXT,
  snippet         TEXT,
  body_text       TEXT,           -- plain-text body for AI processing
  body_html       TEXT,           -- for display
  received_at     TIMESTAMPTZ,
  category        email_category DEFAULT 'inbox',
  draft_status    draft_status DEFAULT 'pending',
  is_read         BOOLEAN DEFAULT false,
  synced_at       TIMESTAMPTZ DEFAULT now(),

  UNIQUE(user_id, gmail_message_id)
);

CREATE INDEX idx_emails_user_category ON emails(user_id, category, received_at DESC);
CREATE INDEX idx_emails_user_draft_status ON emails(user_id, draft_status);

-- ──────────────────────────────────────────
-- Drafts (AI-generated reply drafts)
-- ──────────────────────────────────────────
CREATE TABLE drafts (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email_id       UUID REFERENCES emails(id) ON DELETE CASCADE,
  user_id        UUID REFERENCES users(id) ON DELETE CASCADE,
  body           TEXT NOT NULL,
  model          TEXT,             -- e.g. 'claude-sonnet-4-6'
  prompt_version TEXT,             -- track prompt iterations
  missing_fields TEXT[],           -- fields needed before draft can be written
  generated_at   TIMESTAMPTZ DEFAULT now(),
  edited_at      TIMESTAMPTZ,
  copied_at      TIMESTAMPTZ       -- track when user copies to clipboard
);

CREATE INDEX idx_drafts_email ON drafts(email_id);

-- ──────────────────────────────────────────
-- Sync log (debugging / audit trail)
-- ──────────────────────────────────────────
CREATE TABLE sync_log (
  id          BIGSERIAL PRIMARY KEY,
  user_id     UUID REFERENCES users(id) ON DELETE CASCADE,
  event       TEXT,              -- 'initial_sync' | 'webhook' | 'poll'
  emails_seen INT DEFAULT 0,
  emails_new  INT DEFAULT 0,
  error       TEXT,
  created_at  TIMESTAMPTZ DEFAULT now()
);
