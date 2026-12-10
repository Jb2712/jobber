-- One-time reset before launch: show #001 airs on 10 December 2026, with a preview, #000, on 9 December.
-- Everything played before this point was testing. Deleting those shows also deletes their plays, answers,
-- disputes and question usage, so numbering restarts at #000 and the tested questions return to the pool
-- (content/lineup.json holds them back until every other question has aired). Test achievements go too.
delete from player_achievements;
delete from shows where created_at < timestamptz '2026-12-10 06:00:00+00';
