-- Add an enable/disable flag to business users. Login blocking is enforced by
-- the Supabase Auth ban set in admin-user-manager; this column records the
-- state for display. Existing users default to enabled.

BEGIN;

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

DO $$
DECLARE
  v_function REGPROCEDURE;
  v_readiness_before TEXT;
  v_readiness_after TEXT;
BEGIN
  v_function := to_regprocedure('public.mcp_get_readiness()');
  IF v_function IS NULL THEN
    RAISE EXCEPTION 'MCP_RELEASE_CONTRACT_UPDATE_FAILED: readiness function is missing';
  END IF;

  SELECT pg_get_functiondef(v_function) INTO v_readiness_before;
  v_readiness_after := replace(v_readiness_before, E'\r\n', E'\n');
  v_readiness_after := replace(
    v_readiness_after,
    '2026-09-14-review-text-unbounded',
    '2026-12-01-user-active-status'
  );
  v_readiness_after := replace(
    v_readiness_after,
    '02093539289439df2e5081c4208ea41e0528d27b8cbe54b301070c36ab039376',
    '5c0a851ac2efe316c3104bf65845af3aa220b0dabf13ea1a87bff9cd70c04427'
  );
  IF position('"2026-09-14_review_text_unbounded"' IN v_readiness_after) = 0 THEN
    v_readiness_after := replace(
      v_readiness_after,
      E'"2026-09-07_workbench_shanghai_calendar_day"\n    ]',
      E'"2026-09-07_workbench_shanghai_calendar_day",\n      "2026-09-14_review_text_unbounded"\n    ]'
    );
  END IF;
  v_readiness_after := replace(
    v_readiness_after,
    '''migrationVersion'', ''2026-09-14_review_text_unbounded''',
    '''migrationVersion'', ''2026-12-01_user_active_status'''
  );

  IF position('2026-12-01-user-active-status' IN v_readiness_after) = 0
     OR position('5c0a851ac2efe316c3104bf65845af3aa220b0dabf13ea1a87bff9cd70c04427' IN v_readiness_after) = 0
     OR position('"2026-09-14_review_text_unbounded"' IN v_readiness_after) = 0
     OR position('''migrationVersion'', ''2026-12-01_user_active_status''' IN v_readiness_after) = 0 THEN
    RAISE EXCEPTION 'MCP_RELEASE_CONTRACT_UPDATE_FAILED: readiness contract was not updated';
  END IF;

  EXECUTE v_readiness_after;
END;
$$;

COMMIT;
