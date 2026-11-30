-- A duo has no team name: it is named after its two players ("Bruno Alves / Carla Souza").
-- Same names inside one division (unlikely) get " (2)", " (3)"… to keep names unique.
WITH duo_names AS (
  SELECT t.id,
         t.division_id,
         string_agg(p.name, ' / ' ORDER BY tp.sort_order) AS new_name
  FROM teams t
  JOIN divisions d ON d.id = t.division_id AND d.modality = 'DUO'
  JOIN team_players tp ON tp.team_id = t.id
  JOIN players p ON p.id = tp.player_id
  GROUP BY t.id, t.division_id
),
numbered AS (
  SELECT id,
         new_name,
         row_number() OVER (PARTITION BY division_id, new_name ORDER BY id) AS n
  FROM duo_names
)
UPDATE teams t
SET name = CASE WHEN numbered.n = 1 THEN numbered.new_name
                ELSE numbered.new_name || ' (' || numbered.n || ')' END
FROM numbered
WHERE numbered.id = t.id;
