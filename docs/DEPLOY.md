# Putting JOBBER online

JOBBER runs on **Vercel** (the website) and **Neon** (the Postgres database). Both have free plans.
Vercel's free Hobby plan is for non-commercial use: fine while JOBBER is free. If you add ads or
charge money, move to Vercel Pro.

Everything in the code is ready. What's left needs your accounts.

## 1. GitHub: back up the code (do this first)

1. On github.com, create a new **private** repository named `jobber`. Leave it empty: no README, no licence.
2. Tell Claude the repository name (for example `yourname/jobber`). Claude pushes the code to it.

## 2. Neon: the database

1. Sign up at neon.com (free plan).
2. Create a project named `jobber`. For the region, pick **AWS Europe (London)**. It sits next to the
   website's server region (see `vercel.json`).
3. On the project dashboard, click **Connect**, turn on **Connection pooling**, and copy the connection
   string. It starts `postgresql://` and its host contains `-pooler`. This is a password: don't share it in chat.

## 3. Vercel: the website

1. Sign up at vercel.com **with your GitHub account** (Hobby plan).
2. **Add New… → Project**, then import the `jobber` repository. Vercel detects Next.js; leave the build settings alone.
3. Before clicking Deploy, open **Environment Variables** and add:

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | the Neon connection string from step 2 |
   | `SESSION_SECRET` | any random text of 32+ characters (use a password generator) |

   The site uses Vercel's own address automatically. Add `NEXT_PUBLIC_SITE_URL` only if you later
   connect your own domain (for example `https://jobber.gg`).

4. Click **Deploy**. Each build first runs `npm run db:setup`, which creates the tables, imports the
   questions, and sets up the shows from show #1 to today. Then the site is built.
5. To change a variable later: **Settings → Environment Variables**, edit it, then
   **Deployments → ⋯ → Redeploy**.

Once that's done, anyone with the link can play. Search engines are kept out until you add
`ALLOW_INDEXING` = `true` and redeploy. That's your "fully public" switch.

## Every day after that

- **New shows** appear at 06:00 GMT. The first visitor of the day creates the show: the planned
  lineup in `content/lineup.json` when that date is planned, otherwise an automatic pick of unused questions.
- **New questions** go out with the next push to GitHub. Vercel rebuilds, and `db:setup` imports them.
  Questions already used and shows already played are never changed.
- **Content runway:** each day uses 7 questions that never come back as daily questions. Keep
  `content/lineup.json` planned well ahead (`npm run content:lineup -- 14` plans 14 days). If the questions
  run out, the home page shows "Tonight's card is still being booked" instead of a show.

## Launching on a different date

Show #001 airs on `NEXT_PUBLIC_LAUNCH_DATE`, which defaults to 2026-12-10, and a preview, show #000, airs
the day before. To launch on a later day, set `NEXT_PUBLIC_LAUNCH_DATE` to that date and re-plan the lineup
from it (`npx tsx scripts/content/lineup.ts <days> <first-show-date>`) **before** the first deploy.
Otherwise the setup builds shows back to the old date and uses up questions on them.

The first deploy after 9 December 2026 ran a one-time reset (migration `002_relaunch_reset`) that removed
the test shows and plays. The questions those tests used are listed under `held` in `content/lineup.json`
and are only scheduled after every other question has aired.

## Checking a deployment

```
E2E_BASE_URL=https://your-site.vercel.app npm run test:e2e
```

This plays a full show (skipping every question) and checks the security headers and the Tape Library.
The run is recorded as a real play, so run it against a preview or right after launch.

The "Beat my score" test (`e2e/challenge.spec.ts`) plays as nine people in separate browsers, so it only runs
against a local server with a fresh database:

```
export PGLITE_DIR=/tmp/jobber-e2e && rm -rf $PGLITE_DIR
npm run db:setup && npm run build && DISABLE_RATE_LIMIT=true npx next start -p 3100
E2E_BASE_URL=http://localhost:3100 npm run test:e2e        # in a second terminal
```

## Challenge links and their numbers

"Challenge a mate" links look like `/c/7K3MQ9TZ` and point at one finished play, so the score in a link
can't be edited. Migration `004_challenges` adds them and runs by itself on the next deploy. To see
how they are doing:

```
DATABASE_URL='postgresql://…' npm run stats:challenges -- --days 7
```

`docs/ANALYTICS.md` explains every line and has SQL for deeper digging.

## If something goes wrong

- **Build fails with "DATABASE_URL is not set":** add it in step 3, then redeploy.
- **Build fails mentioning SCRAM or channel binding:** delete `&channel_binding=require` from the end of
  `DATABASE_URL` and redeploy.
- **"SESSION_SECRET (32+ chars) is required":** the secret is missing or too short.
- **Region error on deploy:** remove the `regions` line from `vercel.json`. Vercel then uses its default region.
