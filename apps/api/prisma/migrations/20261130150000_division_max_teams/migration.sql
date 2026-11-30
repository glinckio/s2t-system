-- Every division gets a number of spots (maxTeams): 16, or more if it already has more teams.
UPDATE "divisions" d
SET "rules" = d."rules" || jsonb_build_object(
  'maxTeams',
  GREATEST(16, (SELECT count(*) FROM "teams" t WHERE t."division_id" = d."id"))
)
WHERE NOT (d."rules" ? 'maxTeams');
