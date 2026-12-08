# Design reference — what the benchmarks do well

Internal notes from hands-on Playwright sessions (desktop 1440×900 and mobile 390×844, 8 Dec 2026) on Krillion, Boreen (.ie/.co.uk) and Minellion. We study principles, not assets: no code, artwork, copy, questions or branding is reused.

## Krillion (krillion.io) — "the daily dive"
* **The world is the UI.** Full-bleed pixel ocean; the boat floats at the waterline; the home screen is just: wordmark → one-line tagline → rules line ("7 prompts · 25 seconds each · rarer answers sink deeper") → one huge CTA ("BEGIN DESCENT") → a quiet row of secondary modes (Archive, Themed packs, Unlimited) and the dive number. No marketing sections.
* **HUD:** depth (left), 7 square progress pips (centre), score (right); tiny sound / settings icon buttons in corners.
* **Question flow:** question card sits on the waterline; answer bar docked to the bottom with a ring timer, input and a single verb button ("DIVE"). A 3-second "the clock starts in 3" pre-roll before each question removes the reading-penalty.
* **Wrong answer:** inline line under the input (`"zzzqq": no echo. try again`) — never a modal. Unlimited retries within the time.
* **Fuzzy matches:** "corrects to X — submit again to confirm · or edit". Good idea, but we saw it suggest an unrelated team for a short input; our matcher must be stricter (resolve against all known names first).
* **Reveal = suspense.** The answer plate physically sinks past dashed tier lines (Plankton 10 → One in a Krillion 100) and stops at its tier; the depth counter spins up. The tier ladder is the reward visualisation.
* **Player-paced:** after a result, a single "DESCEND ▼" button continues. Timeouts read "NOTHING LANDED · +0 PTS".
* Pixel font for flavour (VT323) but the question itself is large and readable.

## Boreen (boreen.ie / .co.uk) — "the daily road"
* Illustrated map as atmosphere, darker overall so the cream wordmark pops; CTA panel is a compact card at the bottom third on both mobile and desktop.
* **Category label + contributor credit** above the question; a **scope hint** line under it ("Any word or phrase you'd hear in Ireland, polite or rude…"). This sharply reduces disputes.
* "Wrong answers don't cost anything." under the input — explicitly removes anxiety.
* **Next-milestone sign** top-right ("↑ Slea Head 120"); vertical milestone rail on the right edge with a "YOU" marker.
* **Dispute button "That should count"** right under a rejection. We adopt this directly as a mechanic.
* Below the fold: genuine, indexable content (What Boreen is, today's road, sample questions from journey #001, links to How to play / FAQ / Archive). SEO without spam.

## Minellion (minellion.io)
* Proves the format survives a heavy theme: chunky native-looking buttons, everything in the theme's visual language, "Not an official … product" disclaimer in the footer.
* Shows the cost of clutter: consent banner + promos + many buttons dilute the first screen. We keep the first screen to one decision.

## Principles we take into JOBBER
1. **The arena is the interface.** Gameplay happens *in* the venue; the score literally fills the seats.
2. **One decision on the first screen.** Wordmark, show number/date, the five-stop career, one CTA, quiet secondary modes.
3. **Suspenseful, legible reveal.** Our ladder is the *card*: Jobber → Undercard → Midcarder → Main Eventer → World Champion → Hall of Famer. The answer climbs the billing.
4. **Fair clock.** 3-second pre-roll; server deadline starts after it. Wrong answers are free.
5. **Scope line under every question**, dispute button under every rejection.
6. **Player-paced continue**, short transitions, never a modal during play.
7. **Real content below the fold** for SEO and first-time understanding.
8. **Readable first, retro second.** Pixel type only for HUD numerals and labels.

## Where JOBBER differs
* Wrestling-poster typography (condensed, slanted, cream/red/charcoal) instead of terminal or serif.
* A mascot wrestler who reacts to every answer and walks into bigger venues.
* Five distinct venues rather than a continuous gradient.
* Leagues ("Your Promotion") and Power Rankings are first-class, with server-recorded scores.
