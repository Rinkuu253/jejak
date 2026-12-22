CREATE TABLE "login_throttle" (
	"account" text NOT NULL,
	"ip" text NOT NULL,
	"hits" integer DEFAULT 0 NOT NULL,
	"reset_at" timestamp with time zone NOT NULL,
	CONSTRAINT "login_throttle_account_ip_pk" PRIMARY KEY("account","ip")
);
--> statement-breakpoint
CREATE TABLE "revoked_tokens" (
	"id" uuid PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "session_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX "login_throttle_reset_idx" ON "login_throttle" USING btree ("reset_at");--> statement-breakpoint

-- ---------------------------------------------------------------- Sign-in limits
-- Per 15 minutes: 5 wrong passwords for one account from one address, 50 for one account from anywhere, 50 from one
-- address. A stranger can therefore block their own address, not the account's owner, and never an open session.
-- login_attempt() and find_session(uuid) stay for the version that is live while this migration runs.
CREATE FUNCTION login_begin(p_account text, p_ip text) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_ip text := coalesce(nullif(p_ip, ''), '?');
  v_wait int := 0;
  k record;
  r login_throttle%ROWTYPE;
BEGIN
  DELETE FROM login_throttle t USING (
    SELECT account, ip FROM login_throttle WHERE reset_at < now() - interval '1 hour' LIMIT 100 FOR UPDATE SKIP LOCKED
  ) old WHERE t.account = old.account AND t.ip = old.ip;

  -- Always in this order, and each upsert locks its row until commit: attempts sent together are counted one by one.
  FOR k IN SELECT * FROM (VALUES (1, p_account, v_ip, 5), (2, p_account, '', 50), (3, '', v_ip, 50)) AS x(ord, account, ip, max_hits)
           WHERE NOT (x.ord = 3 AND v_ip = '?') ORDER BY x.ord
  LOOP
    INSERT INTO login_throttle AS t (account, ip, hits, reset_at) VALUES (k.account, k.ip, 1, now() + interval '15 minutes')
    ON CONFLICT (account, ip) DO UPDATE SET
      hits = CASE WHEN t.reset_at <= now() THEN 1 ELSE t.hits + 1 END,
      reset_at = CASE WHEN t.reset_at <= now() THEN excluded.reset_at ELSE t.reset_at END
    RETURNING * INTO r;
    IF r.hits > k.max_hits THEN
      v_wait := greatest(1, ceil(extract(epoch FROM r.reset_at - now()))::int);
      -- A refused attempt counts nowhere, so one blocked address can't use up the account's own limit.
      UPDATE login_throttle SET hits = hits - 1
      WHERE (account, ip) IN (SELECT y.account, y.ip FROM (VALUES (1, p_account, v_ip), (2, p_account, ''), (3, '', v_ip)) AS y(ord, account, ip)
                              WHERE y.ord <= k.ord);
      RETURN v_wait;
    END IF;
  END LOOP;
  RETURN 0;
END $$;
--> statement-breakpoint

CREATE FUNCTION login_succeeded(p_user uuid, p_ip text) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_ip text := coalesce(nullif(p_ip, ''), '?');
  v_version int;
BEGIN
  UPDATE login_throttle SET hits = 0 WHERE account = p_user::text AND ip = v_ip;
  UPDATE login_throttle SET hits = greatest(hits - 1, 0) WHERE account = p_user::text AND ip = '';
  UPDATE login_throttle SET hits = greatest(hits - 1, 0) WHERE account = '' AND ip = v_ip;
  UPDATE users SET last_login_at = now() WHERE id = p_user RETURNING session_version INTO v_version;
  RETURN v_version;
END $$;
--> statement-breakpoint

CREATE FUNCTION login_unlock(p_user uuid) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  DELETE FROM login_throttle WHERE account = p_user::text
$$;
--> statement-breakpoint

-- Shown in the user list. Same limits as login_begin().
CREATE FUNCTION login_locked_until(p_user uuid) RETURNS timestamptz
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT max(reset_at) FROM login_throttle
  WHERE account = p_user::text AND reset_at > now() AND hits >= CASE WHEN ip = '' THEN 50 ELSE 5 END
$$;
--> statement-breakpoint

-- ---------------------------------------------------------------- Sessions
CREATE FUNCTION revoke_token(p_token uuid, p_expires timestamptz) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  DELETE FROM revoked_tokens WHERE expires_at < now();
  INSERT INTO revoked_tokens (id, expires_at) VALUES (p_token, p_expires) ON CONFLICT DO NOTHING;
$$;
--> statement-breakpoint

-- Like find_session(uuid), but the token's session must still stand, and a sign-in block doesn't end open sessions.
CREATE FUNCTION find_session(p_user uuid, p_version int, p_token uuid)
RETURNS TABLE (
  id uuid, unit_id uuid, role_id uuid, role_name text, all_units boolean, full_name text, username text, permissions text[]
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT u.id, u.unit_id, u.role_id, r.name, r.all_units, u.full_name, u.username::text,
    coalesce((
      SELECT array_agg(p ORDER BY p)
      FROM role_permissions rp
      JOIN menus m ON m.id = rp.menu_id
      CROSS JOIN LATERAL unnest(ARRAY[
        CASE WHEN rp.can_view   AND 'view'   = ANY (m.actions) THEN m.key || '.view'   END,
        CASE WHEN rp.can_create AND 'create' = ANY (m.actions) THEN m.key || '.create' END,
        CASE WHEN rp.can_update AND 'update' = ANY (m.actions) THEN m.key || '.update' END,
        CASE WHEN rp.can_delete AND 'delete' = ANY (m.actions) THEN m.key || '.delete' END,
        CASE WHEN rp.can_export AND 'export' = ANY (m.actions) THEN m.key || '.export' END
      ]) AS p
      WHERE rp.role_id = r.id AND p IS NOT NULL
    ), '{}')
  FROM users u
  JOIN roles r ON r.id = u.role_id
  JOIN units un ON un.id = u.unit_id
  WHERE u.id = p_user
    AND u.is_active
    AND u.session_version = p_version
    AND NOT EXISTS (SELECT 1 FROM revoked_tokens t WHERE t.id = p_token)
    AND (un.is_active OR r.all_units)
$$;
