-- Division rules gain a competition format, and the group stage stores the total number of
-- qualifiers (overall table) instead of a per-group count.
--   qualifiersPerGroup > 0 → GROUPS_KNOCKOUT with qualifiers = groupCount × qualifiersPerGroup
--   qualifiersPerGroup = 0 → ROUND_ROBIN (one table, no bracket)
UPDATE "divisions"
SET "rules" = CASE
  WHEN ("rules" -> 'groupStage' ->> 'qualifiersPerGroup')::int > 0 THEN
    ("rules" - 'groupStage') || jsonb_build_object(
      'format', 'GROUPS_KNOCKOUT',
      'groupStage', jsonb_build_object(
        'groupCount', ("rules" -> 'groupStage' ->> 'groupCount')::int,
        'qualifiers', GREATEST(
          2,
          ("rules" -> 'groupStage' ->> 'groupCount')::int
            * ("rules" -> 'groupStage' ->> 'qualifiersPerGroup')::int
        )
      )
    )
  ELSE ("rules" - 'groupStage' - 'knockoutMatchRules') || jsonb_build_object('format', 'ROUND_ROBIN')
END
WHERE NOT ("rules" ? 'format');
