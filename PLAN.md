# JOBBER — Build plan

Daily wrestling trivia. *Everyone starts as a jobber. Earn your main event.*

## Architecture

| layer | choice | why |
|---|---|---|
| Framework | Next.js 16 (App Router) + React 19 + TypeScript | SSR for SEO pages, route handlers for the API, Vercel-native |
| Styling | Tailwind CSS v4 + CSS variables from `DESIGN_SYSTEM.md` | tokens in one place, tiny CSS |
| Database | PostgreSQL (Supabase in production) via `pg`; **PGlite** (embedded Postgres/WASM) for local dev & tests | one SQL dialect everywhere, zero paid services locally |
| Auth | Own session cookies: anonymous guest id by default, optional username + password account (scrypt) with recovery code | no mandatory sign-up, works locally, no email provider needed |
| Art | Procedural pixel art drawn to `<canvas>` from code (sprites as palette-indexed strings); the same drawing code renders static PNGs (favicon, OG, share images) with `@napi-rs/canvas` | original, tiny, animatable (crowd size, lights) |
| Sound | Synthesised with WebAudio at runtime (bell, crowd pop, buzzer, tick) | original, no licensing, muted by default |
| Tests | Vitest (logic + services on in-memory PGlite), Playwright (e2e + screenshots) | |

Separation:
```
src/game/       pure rules: config, normalise, matcher, scoring, progression, share, achievements
src/content/    content schema, catalogue, rarity estimation, loaders
src/server/     db client + migrations, services (shows, plays, players, leagues, admin), security
src/art/        isomorphic pixel-art renderers (arenas, mascot, belts, crowd, effects)
src/app/        routes (pages + /api route handlers)
src/components/ UI
content/        question JSON (source of truth for seeding), popularity cache
scripts/        validate content, estimate rarity, migrate, seed, build static assets
```

Server-authoritative flow: browser never receives an answer list before finishing; scores are computed only on the server; each question has a server deadline (`revealed_at + 3s pre-roll + 25s + 1.5s grace`); submissions are idempotent by client request id; one daily play per player per show (unique index).

## Milestones

1. Research, architecture, design system docs, scaffold ✅ when docs + app boots
2. Branding & art: wordmark, favicon, 5 arenas, mascot states, ring/ramp/crowd, belts, rarity icons, badges, effects
3. Gameplay loop: schema, services, API, game screen, timer, retries, skip, refresh recovery
4. Content tooling: validator, rarity estimation, seed/import, admin question editor
5. Progression: crowd growth, lighting, arena transitions, reveal animation, sound
6. Results, share text + image, OG images, Career Record, Trophy Cabinet
7. Dark Matches (unlimited + themed), Tape Library (archive)
8. Accounts, Your Promotion (leagues), Power Rankings, Admin panel (questions, schedule, disputes, corrections, rarity review, metrics)
9. 210+ verified questions (research team), validation clean
10. Security, accessibility, performance, automated tests
11. Three visual QA passes with screenshots at 320/375/390/430/768/1280/1920
12. Deployment docs, final report

Progress is tracked in `PROGRESS.md`.
