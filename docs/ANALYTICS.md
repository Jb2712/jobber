# Analytics: the "Beat my score" funnel

JOBBER has no third-party analytics. A handful of events go into the site's own `events` table
(`kind`, `player_id`, `meta` jsonb, `created_at`). They use the same strictly necessary player cookie
as the game, so there is no new cookie and no consent banner. Answers are never recorded in an event,
and nothing is sent to an ad platform.

## Quick read

```sh
npm run stats:challenges                                  # local PGlite (.data/)
DATABASE_URL='postgresql://…' npm run stats:challenges -- --days 7
DATABASE_URL='postgresql://…' npm run stats:challenges -- --json
```

The script only reads. Use the Neon connection string from the Vercel project settings.

## Events

| kind | when | meta |
|---|---|---|
| `challenge_share` | Each tap on "Challenge a mate" / "Challenge someone else" | `code`, `show`, `method` (`sheet` or `copy`), `outcome` |
| `challenge_visit` | A challenge link (`/c/CODE`) is opened in a browser that runs the game | `code`, `show`, `relation`, `source` |
| `show_start` | The first question of a show is revealed ("Ring the bell") | `show`, `mode`, `challenge`, `source` |
| `show_complete` | A play switches to complete, once per play | `show`, `mode`, `challenge`, `source`, `score` |
| `challenge_complete` | Same moment, only when the play came from a friend's challenge | as above, plus `code`, `challenger_score` |

### What each value means

- **`outcome`** on `challenge_share`:
  - `opened`: the phone share sheet appeared.
  - `shared`: a target was picked in the sheet. The OS reports this, not whether the message was sent.
  - `dismissed`: the sheet was closed.
  - `copied`: the link was copied (desktop, or a phone without a sheet).
  - `failed`: nothing worked, so the link was shown for manual copying.
- **A challenge counts as created** the first time it is shared or copied (`challenges.first_shared_at`).
  The code itself is minted when results load, so the link is ready inside the tap. An unshared code is not a challenge.
- **`relation`** on `challenge_visit`:
  - `new`: hadn't played that show.
  - `in-progress`: part-way through it.
  - `already-played`: finished it, so the head-to-head shows straight away.
  - `own`: opened their own link.

  Every page load counts, so refreshes are included. Use `count(distinct player_id)` for people.
  Link-preview bots don't run the game, so they are not counted.
- **Opening the share sheet is not a friend finishing.** Sheet opens are `challenge_share` events by the
  sender. A friend finishing is a `challenge_complete` event by the friend.
- **No double counting on refresh.** Completions are logged only when the play's status flips from
  `active` to `complete` in the database, which happens once.

## Attribution: original source vs. the friend who sent the link

Two separate things are stored. They never overwrite each other.

1. **Original source (first touch):** `players.acquisition` (jsonb). It is written once, at the player's
   first show start, and never changed.
   - It holds any `utm_source`, `utm_medium`, `utm_campaign`, `utm_content` and `utm_term` from the landing URL.
   - It holds the referring site's host and the landing path.
   - If the first visit was a friend's challenge, it holds `challenge`.
   - Players who existed before this was added are marked `legacy`.

   Events carry it as `meta.source`. That is `utm_source` if present, else `challenge`, else `ref:<host>`,
   else `direct`, or `unknown` for legacy players.
2. **Immediate referral (per play):** `plays.challenge_code`. This is the friend's challenge the play was
   started from, and events carry it as `meta.challenge`. A player who arrived from a Meta ad
   (`source = meta`) and later plays a friend's challenge keeps `source = meta` and gets
   `challenge = <code>` on that play.

Campaign tags are captured from the first page of a tab, so they survive a click through to `/play`.
A later landing that has its own tags replaces the stored ones before the first show starts.

## Useful SQL

```sql
-- Funnel for the last 7 days
select kind, meta->>'outcome' as outcome, count(*), count(distinct player_id) as people
from events
where kind like 'challenge_%' and created_at > now() - interval '7 days'
group by 1, 2 order by 1, 2;

-- Friend completions per challenge created (a rough viral coefficient)
select (select count(*) from events where kind = 'challenge_complete')::numeric
     / nullif((select count(*) from challenges where first_shared_at is not null), 0) as completions_per_challenge;

-- Best-performing challenges
select meta->>'code' as code, count(*) as friend_completions
from events where kind = 'challenge_complete'
group by 1 order by 2 desc limit 20;

-- New players by original source and campaign
select coalesce(acquisition->>'utm_source', case when acquisition ? 'challenge' then 'challenge' end,
                'ref:' || (acquisition->>'referrer'), 'direct') as source,
       acquisition->>'utm_campaign' as campaign, count(*)
from players where acquisition is not null and not acquisition ? 'legacy'
group by 1, 2 order by 3 desc;
```
