-- "Beat my score" challenges. A challenge is a short public code for one completed daily-show play;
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
