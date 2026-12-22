-- Replaced in 0010 by find_session(uuid, integer, uuid), login_begin and login_succeeded. They run with the owner's rights,
-- so they shouldn't stay around unused.
DROP FUNCTION IF EXISTS find_session(uuid);
--> statement-breakpoint
DROP FUNCTION IF EXISTS login_attempt(uuid, boolean);
--> statement-breakpoint
-- Our functions always look up tables in public, whatever search_path the caller has set. The three app_* helpers stay as
-- they are: they touch no table, and row level security calls them for every row, which this setting would slow down.
DO $$
DECLARE f regprocedure;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f' AND p.proconfig IS NULL
      AND p.proname NOT IN ('app_unit_id', 'app_all_units', 'app_user_id')
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid = p.oid AND d.classid = 'pg_proc'::regclass AND d.deptype = 'e')
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public, pg_temp', f);
  END LOOP;
END $$;
