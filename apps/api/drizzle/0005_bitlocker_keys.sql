CREATE TABLE "bitlocker_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"asset_id" uuid NOT NULL,
	"drive" text NOT NULL,
	"key_id" text,
	"recovery_key" text NOT NULL,
	"reported_by" uuid,
	"first_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bitlocker_keys_asset_key" UNIQUE("asset_id","recovery_key")
);
--> statement-breakpoint
ALTER TABLE "bitlocker_keys" ADD CONSTRAINT "bitlocker_keys_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bitlocker_keys" ADD CONSTRAINT "bitlocker_keys_reported_by_users_id_fk" FOREIGN KEY ("reported_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint

-- A key is visible to whoever may see its asset (the assets policy applies inside this subquery).
ALTER TABLE bitlocker_keys ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY asset_visible ON bitlocker_keys USING (EXISTS (SELECT 1 FROM assets a WHERE a.id = asset_id))
  WITH CHECK (EXISTS (SELECT 1 FROM assets a WHERE a.id = asset_id));
--> statement-breakpoint

-- Move the keys already uploaded: every stored report, plus the asset's current device info.
WITH source AS (
  SELECT r.asset_id, r.payload->'device' AS device, r.uploaded_by AS by_user, r.received_at AS seen_at
  FROM device_reports r
  WHERE r.asset_id IS NOT NULL AND jsonb_typeof(r.payload->'device') = 'object'
  UNION ALL
  SELECT a.id, a.device_info, a.updated_by, coalesce((a.device_info->>'checked_at')::timestamptz, a.updated_at)
  FROM assets a
  WHERE jsonb_typeof(a.device_info) = 'object'
), found AS (
  SELECT s.asset_id, s.by_user, s.seen_at, e.value AS recovery_key,
         m[1] AS n, coalesce(m[2]::int, 1) AS k, s.device->>('bitlocker_' || m[1]) AS status
  FROM source s
  CROSS JOIN LATERAL jsonb_each_text(s.device) e
  CROSS JOIN LATERAL regexp_match(e.key, '^bitlocker_(\d+)_recovery_key(?:_(\d+))?$') m
  WHERE m IS NOT NULL AND e.value ~ '^\d{6}(-\d{6}){7}$'
), parsed AS (
  SELECT f.*, coalesce(nullif(split_part(f.status, ' ', 1), ''), 'Drive ' || f.n) AS drive,
         (SELECT upper(g.id[1]) FROM regexp_matches(f.status, '\{([0-9A-Fa-f-]{36})\}', 'g') WITH ORDINALITY AS g(id, pos) WHERE g.pos = f.k) AS key_id
  FROM found f
)
INSERT INTO bitlocker_keys (asset_id, drive, key_id, recovery_key, reported_by, first_seen_at, last_seen_at)
SELECT DISTINCT ON (asset_id, recovery_key) asset_id, drive, key_id, recovery_key, by_user,
       min(seen_at) OVER (PARTITION BY asset_id, recovery_key), max(seen_at) OVER (PARTITION BY asset_id, recovery_key)
FROM parsed
ORDER BY asset_id, recovery_key, seen_at DESC;
--> statement-breakpoint
UPDATE assets a
SET device_info = a.device_info - (SELECT array_agg(k) FROM jsonb_object_keys(a.device_info) k WHERE k ~ '^bitlocker_\d+_recovery_key')
WHERE EXISTS (SELECT 1 FROM jsonb_object_keys(a.device_info) k WHERE k ~ '^bitlocker_\d+_recovery_key');
--> statement-breakpoint
UPDATE device_reports
SET payload = regexp_replace(payload::text, '\d{6}(-\d{6}){7}', '[disimpan di BitLocker database]', 'g')::jsonb
WHERE payload::text ~ '\d{6}(-\d{6}){7}';
--> statement-breakpoint

-- New menus are off for existing roles. Turn this one on for roles that manage roles (Admin IT); others are up to them.
INSERT INTO menus (key, label, group_label, sort_order, actions)
VALUES ('bitlocker', 'BitLocker database', 'Aset', 45, ARRAY['view'])
ON CONFLICT (key) DO NOTHING;
--> statement-breakpoint
INSERT INTO role_permissions (role_id, menu_id, can_view)
SELECT rp.role_id, b.id, true
FROM role_permissions rp
JOIN menus m ON m.id = rp.menu_id AND m.key = 'roles'
CROSS JOIN menus b
WHERE b.key = 'bitlocker' AND rp.can_update
ON CONFLICT (role_id, menu_id) DO UPDATE SET can_view = true;
