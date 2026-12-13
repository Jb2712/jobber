# JOBBER — Content Guide

How questions are written, researched, verified, scored and published.
Applies to editors using the admin panel and to anyone adding JSON content.

## 1. What makes a good JOBBER question

* **Open-ended with a deep pool.** "Name a wrestler who has held the Intercontinental Championship" has ~100 correct answers, from The Miz (everyone says it) to Dean Douglas (almost nobody does). That spread is the game.
* **Objectively checkable.** Every accepted answer must appear in a reliable source list. No "best", "greatest", "most popular", no "is known for".
* **Precise scope.** State the promotion, era and cutoff. "WWF/WWE", "1979–2026", "men's", "singles", "as of 30 November 2026".
* **At least one 100-point answer.** If every answer is famous (e.g. the four members of Evolution), the question can't reward deep knowledge. Pools should have **8+ answers**, ideally 15+.
* **Not all championships.** A show mixes categories (see §6). Title-holder questions are the backbone, but cap them at two per show.
* **Spoiler-free text.** The question must not contain an answer.
* **Video games from the PS2/DS era onward.** Video game questions only cover games for the PlayStation 2, Nintendo DS and later systems. No NES, SNES, N64, PlayStation 1 or older games, so a series question starts at its first PS2-era game.
* **No Hall of Fame class questions.** Players found them too hard; the old ones are retired.

Wording pattern:

```
text:   Name a wrestler who has won the men's Royal Rumble match.
scope:  Any men's Royal Rumble match winner, 1988–2026. Co-winners count.     ← shown under the question while playing
explanation: Every winner … Bret Hart and Lex Luger were co-winners in 1994.   ← shown on the results screen
```

## 2. File format

Questions live in `content/questions/*.json` (an array per file) and are validated by `src/content/schema.ts`.
See `content/questions/00-example-royal-rumble.json` for a complete example.

| field | meaning |
|---|---|
| `id` | unique kebab-case slug, descriptive (`ic-champions-1990s`) |
| `text` | the question, starts with "Name …", ends with "." |
| `scope` | ≤160 chars, shown during play: era, cutoff, edge cases |
| `explanation` | ≤600 chars, shown after the show: what counted and why |
| `category` | one of the keys in `CATEGORIES` (`src/game/config.ts`) |
| `themes` | zero or more `THEMES` keys — used by themed Dark Matches |
| `difficulty` | 1 = casual fans can name one … 5 = only hardcore fans can name any |
| `cutoff` | ISO date for open lists (`2026-11-30`), `null` for closed history |
| `status` | `verified` only after every answer was checked against a source; otherwise `draft`. `retired` takes a question out of rotation for good (it is never dealt again, in daily shows or Dark Matches), while shows that already ran it keep their copy |
| `sources[]` | `{url, title, accessed}` — the page(s) you actually checked |
| `verification` | `{method, date, by}` — how it was checked ("table cross-checked row by row") |
| `answers[]` | see below |

Answer fields:

| field | meaning |
|---|---|
| `name` | canonical display name as fans know it **in this context** |
| `aliases` | other names accepted: ring names, well-known real names, nicknames, abbreviations (`HHH`, `RVD`), common misspellings. **Never** surname-only or names shared with another wrestler (`Hardy`, `Uso`, `Guerrero`) |
| `wiki` | exact English Wikipedia article title (`Edge (wrestler)`, `Dave Bautista`). Used as the entity's identity across questions and for the popularity signal. Omit if no article exists |
| `key` | stable kebab-case id if there's no Wikipedia article (`the-mountie-gimmick`) |
| `est` | editorial rarity estimate: `jobber` · `undercard` · `midcarder` · `main-eventer` · `world-champion` · `hall-of-famer` |
| `tier` | final editor override (rarely needed) |
| `strict` | `true` = only the listed names count (gimmick-specific questions) |
| `note` | private editorial note |

### Aliases are context-aware

By default an answer accepts its own aliases **plus every alias the same entity has anywhere in the catalogue** (so "Hunter Hearst Helmsley" works for any Triple H answer). For gimmick-specific questions set `"strict": true` and list only the names that fit the question.

Matching (see `src/game/matcher.ts`):
* normalises case, accents, punctuation, `&`/`and`, number words, leading "The";
* tries an exact match first against **all** known names — typing a real wrestler who isn't an answer is rejected, never "corrected" to a similar answer;
* allows typos only for 5+ characters (1 edit ≤7 chars, 2 edits ≤12, 3 beyond), and only when the nearest answer is strictly closer than every known non-answer name;
* names of 4 characters or fewer are exact-only.

## 3. Rarity

Points per answer are fixed per show and identical for every player:

| tier | points |
|---|---|
| Botch (wrong/skip/time) | 0 |
| Jobber | 10 |
| Undercard | 25 |
| Midcarder | 45 |
| Main Eventer | 65 |
| World Champion | 85 |
| Hall of Famer | 100 |

**Estimated rarity** (before players exist) blends two signals (`src/content/rarity.ts`):
1. `est` — the editor's judgement of how few players would think of the answer;
2. average monthly English-Wikipedia pageviews of `wiki`, ranked within the question's pool (`npm run content:rarity` refreshes `content/popularity.json`).
An explicit `tier` always wins.

Guidance for `est` within a single question: roughly the most obvious 10–15% → `jobber`; next ~18% → `undercard`; ~20% `midcarder`; ~20% `main-eventer`; ~17% `world-champion`; the most forgotten ~13% → `hall-of-famer`.

**Measured frequency** comes later from real players. The admin "Rarity review" screen compares measured answer share with the estimate and suggests new tiers. Changes only ever apply to **future** shows: each published show stores a snapshot of its answers and points. Players see "X% of players gave this answer" only once a question has at least `MIN_SAMPLE_FOR_PERCENTAGES` (default 50) genuine completed answers; before that the UI says "Estimated rarity".

## 4. Research and verification

* Use official or reliable list sources: WWE.com title histories, Wikipedia championship/event lists (CC BY-SA, cite the page), Wikidata.
* Read individual pages; never bulk-scrape or copy proprietary databases. `python3 scripts/wiki.py` is a polite cached fetcher (Wikipedia rate-limits shared IPs — it backs off automatically).
* Never fabricate an answer, alias, date or citation. If you cannot confirm the complete list, mark the question `draft`. Drafts never enter the public rotation.
* Record the source URL you actually checked and how you checked it.

## 5. Validation

```
npm run content:validate
```
Errors (block publishing): schema problems, duplicate ids/text, duplicate answers, aliases colliding inside a question, a name that points to two different entities across the catalogue (allow deliberate cases in `content/ambiguous-allow.json`), unsafe 1–2 character aliases, non-https sources, future cutoffs.
Warnings (review): thin pools, no 100-point answer, no easy answer, narrow rarity spread, wording.

## 6. Building a show

A daily show is 7 questions. The auto-scheduler (admin → Schedule → "Fill next N days") and editors follow these rules:
1. Q1 is accessible (difficulty 1), difficulty trends gently upward to Q7 (about 4). Players found the early shows too hard, so the ramp targets 1, 1.5, 2, 2.5, 3, 3.5, 4.
2. No two questions from the same category; at most two championship questions; at most one women's-division question (category `womens` or theme `womens`), and none if one ran in either of the two previous shows (so at most one every three days).
3. At most one question from a series of look-alike questions per show. A series is marked by the end of the id: every `…-wrestlemania-opponents` question ("Name a wrestler X faced at WrestleMania") is one series, whatever its category. File these under the wrestler's era (`attitude-era`, `ruthless-aggression`, `pg-era`, `modern-wwe`) so they spread across categories.
4. The planned lineup (`npm run content:lineup`) also keeps tag-team questions to one every four days and Royal Rumble questions off consecutive days.
5. No question is ever reused in another daily show.
6. Unaired daily questions never appear in Dark Matches or themed shows.
7. Seasonal specials (Royal Rumble season, WrestleMania weekend, SummerSlam, Survivor Series, Halloween, Christmas) can pin themed questions and a special title/banner.

Once a show's date arrives it is locked: its question order and answer snapshot never change, except through a logged **score correction** (see the admin Disputes screen), which is published on `/corrections` after the show ends.

## 7. Disputes and corrections

Players can press **"That should count"** on a rejected answer. Editors review submissions in admin → Disputes:
* **Accept** — choose a tier; the answer is added to that show's snapshot (and optionally to the question bank as a new answer or alias), every player who submitted the same normalised answer to that question is re-scored, and a correction record is written.
* **Reject** — with an optional note.
All corrections are listed publicly once the affected show has finished.
