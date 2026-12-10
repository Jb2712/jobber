/* Generated from migrations/*.sql — edit the .sql files and run `npm run db:gen` */
export const MIGRATIONS: { id: string; sql: string }[] = [
  { id: "001_init", sql: `-- JOBBER schema v1
-- All gameplay state lives here; the browser never holds answers or scores it can change.

create table if not exists accounts (
  id uuid primary key,
  username text not null,
  username_lower text not null unique,
  password_hash text not null,
  recovery_hash text not null,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists players (
  id uuid primary key,
  ring_name text not null,
  account_id uuid unique references accounts(id) on delete set null,
  session_version int not null default 1,
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

-- Question bank (seeded from content/questions/*.json, editable in admin)
create table if not exists questions (
  id text primary key,
  text text not null,
  scope text not null,
  explanation text not null,
  category text not null,
  themes text[] not null default '{}',
  difficulty int not null check (difficulty between 1 and 5),
  cutoff date,
  status text not null check (status in ('verified', 'draft', 'retired')),
  -- 'daily' questions are reserved for daily shows (never shown in practice before they air);
  -- 'practice' questions are only used by Dark Matches / themed shows.
  pool text not null default 'daily' check (pool in ('daily', 'practice')),
  sources jsonb not null default '[]'::jsonb,
  verification jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists answers (
  id serial primary key,
  question_id text not null references questions(id) on delete cascade,
  entity_key text not null,
  name text not null,
  aliases text[] not null default '{}',
  wiki text,
  est text,
  tier text not null,
  tier_source text not null default 'estimate',
  strict boolean not null default false,
  note text,
  created_at timestamptz not null default now(),
  unique (question_id, entity_key)
);
create index if not exists answers_entity_idx on answers(entity_key);

-- Known names that are not answers anywhere (sharpen rejection of near-misses)
create table if not exists distractors (
  entity_key text primary key,
  name text not null,
  aliases text[] not null default '{}'
);

-- Shows: daily (public, dated, numbered), practice (Dark Matches, private per run)
create table if not exists shows (
  id serial primary key,
  kind text not null check (kind in ('daily', 'practice')),
  number int,
  show_date date,
  title text,
  special text,
  theme text,
  status text not null default 'scheduled' check (status in ('scheduled', 'published')),
  created_by text,
  created_at timestamptz not null default now()
);
create unique index if not exists shows_daily_date_uq on shows(show_date) where kind = 'daily';
create unique index if not exists shows_daily_number_uq on shows(number) where kind = 'daily';

create table if not exists show_questions (
  show_id int not null references shows(id) on delete cascade,
  position int not null check (position between 0 and 6),
  question_id text not null references questions(id),
  snapshot jsonb not null,
  primary key (show_id, position)
);
create index if not exists show_questions_q_idx on show_questions(question_id);

-- A question can only ever appear in one daily show.
create table if not exists daily_question_usage (
  question_id text primary key references questions(id),
  show_id int not null references shows(id) on delete cascade
);

create table if not exists plays (
  id uuid primary key,
  player_id uuid not null references players(id) on delete cascade,
  show_id int not null references shows(id) on delete cascade,
  mode text not null check (mode in ('daily', 'archive', 'practice')),
  status text not null default 'active' check (status in ('active', 'complete')),
  position int not null default 0,
  score int not null default 0,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (player_id, show_id)
);
create index if not exists plays_show_idx on plays(show_id, status);
create index if not exists plays_player_idx on plays(player_id, mode, status);

create table if not exists play_questions (
  play_id uuid not null references plays(id) on delete cascade,
  position int not null,
  revealed_at timestamptz,
  clock_starts_at timestamptz,
  deadline_at timestamptz,
  status text not null default 'pending' check (status in ('pending', 'active', 'correct', 'skipped', 'timeout')),
  entity_key text,
  answer_text text,
  tier text,
  points int not null default 0,
  fuzzy boolean not null default false,
  resolved_at timestamptz,
  primary key (play_id, position)
);

create table if not exists attempts (
  id bigserial primary key,
  play_id uuid not null references plays(id) on delete cascade,
  position int not null,
  client_id text not null,
  raw text not null,
  normalized text not null,
  result text not null check (result in ('correct', 'incorrect', 'late', 'duplicate')),
  reason text,
  entity_key text,
  created_at timestamptz not null default now(),
  unique (play_id, client_id)
);
create index if not exists attempts_norm_idx on attempts(normalized);

create table if not exists disputes (
  id serial primary key,
  play_id uuid not null references plays(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  show_id int not null references shows(id) on delete cascade,
  position int not null,
  question_id text not null references questions(id),
  raw text not null,
  normalized text not null,
  comment text,
  status text not null default 'open' check (status in ('open', 'accepted', 'rejected')),
  reviewer_note text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  unique (play_id, position, normalized)
);
create index if not exists disputes_status_idx on disputes(status, created_at);

create table if not exists corrections (
  id serial primary key,
  show_id int not null references shows(id) on delete cascade,
  question_id text not null references questions(id),
  position int not null,
  entity_key text not null,
  answer_name text not null,
  accepted_text text not null,
  tier text not null,
  points int not null,
  reason text not null,
  affected_plays int not null default 0,
  created_by text not null,
  created_at timestamptz not null default now()
);

create table if not exists correction_awards (
  correction_id int not null references corrections(id) on delete cascade,
  play_id uuid not null references plays(id) on delete cascade,
  position int not null,
  points_before int not null,
  points_after int not null,
  seen boolean not null default false,
  primary key (correction_id, play_id)
);

create table if not exists player_achievements (
  player_id uuid not null references players(id) on delete cascade,
  achievement text not null,
  unlocked_at timestamptz not null default now(),
  play_id uuid references plays(id) on delete set null,
  primary key (player_id, achievement)
);

create table if not exists leagues (
  id uuid primary key,
  name text not null,
  invite_code text not null unique,
  owner_id uuid not null references players(id) on delete cascade,
  member_limit int not null default 50,
  created_at timestamptz not null default now(),
  archived boolean not null default false
);

create table if not exists league_members (
  league_id uuid not null references leagues(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  display_name text not null,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  removed boolean not null default false,
  primary key (league_id, player_id)
);
create index if not exists league_members_player_idx on league_members(player_id);

create table if not exists league_titles (
  league_id uuid not null references leagues(id) on delete cascade,
  period text not null check (period in ('week', 'month')),
  period_start date not null,
  player_id uuid not null references players(id) on delete cascade,
  display_name text not null,
  score int not null,
  primary key (league_id, period, period_start)
);

-- Rate-limit buckets for actions that must hold across serverless instances
create table if not exists action_log (
  id bigserial primary key,
  actor text not null,
  action text not null,
  created_at timestamptz not null default now()
);
create index if not exists action_log_idx on action_log(actor, action, created_at);

-- Lightweight product events (no personal data): share clicks, mode starts
create table if not exists events (
  id bigserial primary key,
  kind text not null,
  player_id uuid,
  meta jsonb,
  created_at timestamptz not null default now()
);
create index if not exists events_kind_idx on events(kind, created_at);

create table if not exists settings (
  key text primary key,
  value jsonb not null
);
insert into settings(key, value) values ('content_version', '1'::jsonb) on conflict do nothing;

-- Supabase hardening: the browser never talks to the database directly.
-- Row Level Security is enabled with no policies, so the anon/authenticated
-- roles can read nothing; the server connects as the table owner.
do $$
declare t text;
begin
  foreach t in array array['accounts','players','questions','answers','distractors','shows','show_questions',
    'daily_question_usage','plays','play_questions','attempts','disputes','corrections','correction_awards',
    'player_achievements','leagues','league_members','league_titles','action_log','events','settings']
  loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;
` },
  { id: "002_relaunch_reset", sql: `-- One-time reset before launch: show #001 airs on 10 December 2026, with a preview, #000, on 9 December.
-- Everything played before this point was testing. Deleting those shows also deletes their plays, answers,
-- disputes and question usage, so numbering restarts at #000 and the tested questions return to the pool
-- (content/lineup.json holds them back until every other question has aired). Test achievements go too.
delete from player_achievements;
delete from shows where created_at < timestamptz '2026-12-10 06:00:00+00';
` },
  { id: "003_relaunch_renumber", sql: `-- 002 ran while the previous version of the site was still serving, and that version recreated
-- 9 December's show with the old numbering (#002) and the old test questions. Remove any daily show
-- whose number doesn't match its date (show #001 on 10 December 2026); setup then deals #000 again.
delete from shows where kind = 'daily' and number is distinct from (show_date - date '2026-12-10') + 1;
delete from player_achievements;
` },
  { id: "004_challenges", sql: `-- "Beat my score" challenges. A challenge is a short public code for one completed daily-show play;
-- the score and venue shown to a friend are always read from that play, never from the link.
create table if not exists challenges (
  code text primary key,
  play_id uuid not null unique references plays(id) on delete cascade,
  created_at timestamptz not null default now(),
  -- first time the player actually shared or copied the link (the "challenge created" moment)
  first_shared_at timestamptz
);
alter table challenges enable row level security;

-- The challenge a play was started from (the immediate friend referral).
alter table plays add column if not exists challenge_code text references challenges(code) on delete set null;
create index if not exists plays_challenge_idx on plays(challenge_code) where challenge_code is not null;

-- How a player first arrived (campaign tags, referring site, or a friend's challenge). Written once.
alter table players add column if not exists acquisition jsonb;

create index if not exists events_meta_challenge_idx on events((meta->>'code')) where meta ? 'code';
` },
];
