# Meta ads

| File | Size | Placement |
|---|---|---|
| `jobber-royal-rumble-feed.png` | 1080 × 1350 | Facebook and Instagram feeds (4:5) |
| `jobber-royal-rumble-story.png` | 1080 × 1920 | Stories (9:16) |

All words are kept between 300 px from the top and 420 px from the bottom of the story, clear of the
profile bar and the reply/CTA area. Only the arena art runs into those zones.

## Caption

> John Cena was my first thought. Who was yours? Play today’s 7 wrestling questions, then challenge a mate to beat your score.

## "Sample question" label

The question bank was checked on 10 December 2026. No question is worded exactly "Name a Royal Rumble
winner". The nearest ones are listed below, and none has been in a published show: Show #000 and
Show #001 (`content/lineup.json`) use none of them. So the label reads "Sample question", not
"From Show #…".

- `mens-royal-rumble-winners`: "Name a wrestler who has won the men's Royal Rumble match."
  Held back after the old test shows were deleted.
- `royal-rumble-early-entrant-winners`: planned for 13 December.
- `multiple-mens-royal-rumble-winners`: planned for 15 December.
- `womens-royal-rumble-winners-2018-2025`: planned for 25 December.
- `royal-rumble-winners-crowned-at-wrestlemania-2005-2015`: planned for 30 December.

## How they're made

`npm run ads:build` renders both files with `scripts/ads/build.tsx`. It uses the site's own pieces:

- Fonts: Barlow Condensed and Silkscreen.
- Colours: ink, cream, gold, and the red accent on "less obvious".
- The JOBBER wordmark component.
- The rarity tier tiles.
- The Warehouse Gym, drawn by the game's own arena renderer at its normal 4× pixel scale.

Two changes apply to the ad render only; the game's code is untouched:

- The ring is empty, so the viewer pictures their own pick.
- The painted signs on the set are left blank, so the ad copy is the only text on the image.

No photos, logos or footage of real wrestlers or promotions are used.
