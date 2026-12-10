-- 002 ran while the previous version of the site was still serving, and that version recreated
-- 9 December's show with the old numbering (#002) and the old test questions. Remove any daily show
-- whose number doesn't match its date (show #001 on 10 December 2026); setup then deals #000 again.
delete from shows where kind = 'daily' and number is distinct from (show_date - date '2026-12-10') + 1;
delete from player_achievements;
