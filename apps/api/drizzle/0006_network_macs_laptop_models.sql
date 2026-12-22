CREATE TABLE "laptop_model_aliases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"model_id" uuid NOT NULL,
	"key" text NOT NULL,
	CONSTRAINT "laptop_model_aliases_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "laptop_models" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"brand" text NOT NULL,
	"name" text NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "network_macs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"asset_id" uuid,
	"unit_id" uuid,
	"hostname" text,
	"mac" text NOT NULL,
	"active_mac" text,
	"is_random" boolean DEFAULT false NOT NULL,
	"adapter" text,
	"last_ip" text,
	"source" text DEFAULT 'manual' NOT NULL,
	"note" text,
	"last_seen_at" timestamp with time zone,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "network_macs_asset_mac" UNIQUE("asset_id","mac"),
	CONSTRAINT "network_macs_unit_mac" UNIQUE("unit_id","mac"),
	CONSTRAINT "network_macs_owner_check" CHECK (("network_macs"."asset_id" is null) <> ("network_macs"."unit_id" is null)),
	CONSTRAINT "network_macs_source_check" CHECK ("network_macs"."source" in ('pm', 'manual'))
);
--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN "laptop_model_id" uuid;--> statement-breakpoint
ALTER TABLE "laptop_model_aliases" ADD CONSTRAINT "laptop_model_aliases_model_id_laptop_models_id_fk" FOREIGN KEY ("model_id") REFERENCES "public"."laptop_models"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "network_macs" ADD CONSTRAINT "network_macs_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "network_macs" ADD CONSTRAINT "network_macs_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "network_macs" ADD CONSTRAINT "network_macs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "network_macs" ADD CONSTRAINT "network_macs_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "laptop_models_brand_name" ON "laptop_models" USING btree (lower("brand"),lower("name"));--> statement-breakpoint
CREATE INDEX "network_macs_mac_idx" ON "network_macs" USING btree ("mac");--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_laptop_model_id_laptop_models_id_fk" FOREIGN KEY ("laptop_model_id") REFERENCES "public"."laptop_models"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assets_laptop_model_idx" ON "assets" USING btree ("laptop_model_id");--> statement-breakpoint

-- ---------------------------------------------------------------- MAC addresses
-- Linked rows are visible to whoever may see the asset (its policy applies in the subquery); the others follow their unit.
ALTER TABLE network_macs ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY asset_or_unit ON network_macs
  USING (CASE WHEN asset_id IS NULL THEN app_all_units() OR unit_id = app_unit_id()
              ELSE EXISTS (SELECT 1 FROM assets a WHERE a.id = asset_id) END)
  WITH CHECK (CASE WHEN asset_id IS NULL THEN app_all_units() OR unit_id = app_unit_id()
                   ELSE EXISTS (SELECT 1 FROM assets a WHERE a.id = asset_id) END);
--> statement-breakpoint

-- Cards already in the device info: "Wi-Fi: MAC AA-BB-CC-DD-EE-FF [Fixed], Up (10.0.0.5)" (same reading as domain/network.ts).
INSERT INTO network_macs (asset_id, mac, active_mac, is_random, adapter, last_ip, source, last_seen_at, created_by, updated_by)
SELECT DISTINCT ON (a.id, m[2])
  a.id, m[2], substring(m[3] FROM '^Randomized \(([0-9A-F]{2}(?:-[0-9A-F]{2}){5})\)$'), m[3] = 'Randomized / Local', m[1],
  substring(m[4] FROM '\((\d{1,3}(?:\.\d{1,3}){3})\)$'), 'pm',
  coalesce((a.device_info->>'checked_at')::timestamptz, a.updated_at), a.updated_by, a.updated_by
FROM assets a
CROSS JOIN LATERAL jsonb_each_text(a.device_info) e
CROSS JOIN LATERAL regexp_match(e.value, '^(.+): MAC ([0-9A-F]{2}(?:-[0-9A-F]{2}){5}) \[(.+)\], (.*)$') m
WHERE jsonb_typeof(a.device_info) = 'object' AND e.key ~ '^net_\d+$' AND m IS NOT NULL
ORDER BY a.id, m[2], e.key;
--> statement-breakpoint

-- ---------------------------------------------------------------- Laptop brands & types
-- "Dell Inc. Latitude 5440" -> Dell | Latitude 5440, "HP HP EliteBook 840" -> HP | EliteBook 840. No row when there is no type.
CREATE OR REPLACE FUNCTION split_laptop_model(p_raw text) RETURNS TABLE (brand text, name text)
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  v_raw text := trim(regexp_replace(coalesce(p_raw, ''), '\s+', ' ', 'g'));
  v_pattern text;
BEGIN
  SELECT x.b, x.p INTO brand, v_pattern
  FROM (VALUES
    ('Dell', 'dell( inc\.?)?'),
    ('Lenovo', 'lenovo'),
    ('HP', '(hp|hewlett[- ]packard)( inc\.?| company)?'),
    ('Asus', 'asus(tek)?( computer)?( inc\.?)?'),
    ('Acer', 'acer( inc\.?)?'),
    ('Apple', 'apple( inc\.?)?'),
    ('Microsoft', 'microsoft( corporation)?'),
    ('MSI', '(msi|micro-star international)( co\.?,? ?ltd\.?)?'),
    ('Toshiba', 'toshiba( corporation)?'),
    ('Dynabook', 'dynabook( inc\.?)?'),
    ('Fujitsu', 'fujitsu( client computing limited| limited)?'),
    ('Samsung', 'samsung( electronics)?( co\.?,? ?ltd\.?)?'),
    ('Huawei', 'huawei'),
    ('Axioo', 'axioo'),
    ('Advan', 'advan')
  ) AS x(b, p)
  WHERE v_raw ~* ('^' || x.p || '(?= |$)');

  IF brand IS NULL THEN
    brand := split_part(v_raw, ' ', 1);
    name := trim(substr(v_raw, length(brand) + 1));
  ELSE
    name := v_raw;
    WHILE name ~* ('^' || v_pattern || '(?= |$)') LOOP
      name := trim(regexp_replace(name, '^' || v_pattern || '(?= |$)', '', 'i'));
    END LOOP;
  END IF;
  IF name <> '' THEN
    RETURN NEXT;
  END IF;
END $$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION laptop_model_key(p_brand text, p_name text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT coalesce((SELECT lower(s.brand || ' ' || s.name) FROM split_laptop_model(p_brand || ' ' || p_name) s),
                  lower(trim(p_brand) || ' ' || trim(p_name)))
$$;
--> statement-breakpoint

-- Finds the model for a brand + type text, adding it to the master list the first time it shows up.
CREATE OR REPLACE FUNCTION ensure_laptop_model(p_raw text) RETURNS uuid
LANGUAGE plpgsql AS $$
DECLARE
  v_brand text;
  v_name text;
  v_key text;
  v_id uuid;
BEGIN
  SELECT s.brand, s.name INTO v_brand, v_name FROM split_laptop_model(p_raw) s;
  IF v_name IS NULL THEN
    RETURN NULL;
  END IF;
  v_key := lower(v_brand || ' ' || v_name);
  SELECT model_id INTO v_id FROM laptop_model_aliases WHERE key = v_key;
  IF v_id IS NOT NULL THEN
    RETURN v_id;
  END IF;
  INSERT INTO laptop_models (brand, name) VALUES (v_brand, v_name) ON CONFLICT DO NOTHING;
  SELECT id INTO v_id FROM laptop_models WHERE lower(brand) = lower(v_brand) AND lower(name) = lower(v_name);
  INSERT INTO laptop_model_aliases (model_id, key) VALUES (v_id, v_key) ON CONFLICT (key) DO NOTHING;
  SELECT model_id INTO v_id FROM laptop_model_aliases WHERE key = v_key;
  RETURN v_id;
END $$;
--> statement-breakpoint

-- Is it a laptop? "Jenis perangkat" decides when it says so, then a battery in the PM tool's data, then the asset group.
CREATE OR REPLACE FUNCTION assets_set_laptop_model() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_type text := coalesce(NEW.spec->>'machine_device_type', '');
  v_group text := concat_ws(' ', NEW.asset_group, NEW.asset_number);
  v_make text := trim(coalesce(NEW.spec->>'manufacture', ''));
  v_name text := trim(coalesce(NEW.spec->>'machine_device_name', ''));
  v_checked text := nullif(trim(NEW.device_info->>'model'), '');
  v_laptop boolean;
BEGIN
  v_laptop := CASE
    WHEN v_type ~* '(laptop|notebook|ultrabook|\mnb\M)' THEN true
    WHEN v_type ~* '(desktop|\mpc\M|all.?in.?one|server|monitor|printer|tablet)' THEN false
    WHEN NEW.device_info ? 'battery' THEN true
    WHEN v_group ~* '(laptop|notebook|nbk)' THEN true
    WHEN v_checked IS NOT NULL THEN false
    ELSE v_group ~* 'nbpc' AND v_group !~* '(dtp|desktop)'
  END;
  -- What Windows reports wins: the PM tool fills the master's Model with the hostname when it adds a laptop.
  NEW.laptop_model_id := CASE
    WHEN NOT v_laptop THEN NULL
    WHEN v_checked IS NOT NULL THEN ensure_laptop_model(v_checked)
    WHEN v_make <> '' AND v_name <> '' AND lower(v_name) IS DISTINCT FROM lower(NEW.hostname) THEN ensure_laptop_model(v_make || ' ' || v_name)
  END;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER assets_set_laptop_model
BEFORE INSERT OR UPDATE OF spec, device_info, asset_group, asset_number, hostname ON assets
FOR EACH ROW EXECUTE FUNCTION assets_set_laptop_model();
--> statement-breakpoint
UPDATE assets SET spec = spec;
--> statement-breakpoint

-- New menus are off for existing roles: give them what the role may already do with assets (Daftar MAC), and let everyone
-- who sees assets see the types, which only roles that manage roles (Admin IT) may change.
INSERT INTO menus (key, label, group_label, sort_order, actions)
VALUES ('network', 'Daftar MAC', 'Aset', 47, ARRAY['view', 'create', 'update', 'delete']),
       ('models', 'Merek & tipe laptop', 'Master data', 95, ARRAY['view', 'create', 'update', 'delete'])
ON CONFLICT (key) DO NOTHING;
--> statement-breakpoint
INSERT INTO role_permissions (role_id, menu_id, can_view, can_create, can_update, can_delete)
SELECT rp.role_id, n.id, rp.can_view, rp.can_create, rp.can_update, rp.can_delete
FROM role_permissions rp
JOIN menus m ON m.id = rp.menu_id AND m.key = 'assets'
CROSS JOIN menus n
WHERE n.key = 'network'
ON CONFLICT (role_id, menu_id) DO NOTHING;
--> statement-breakpoint
INSERT INTO role_permissions (role_id, menu_id, can_view, can_create, can_update, can_delete)
SELECT rp.role_id, n.id, rp.can_view, g.manage, g.manage, g.manage
FROM role_permissions rp
JOIN menus m ON m.id = rp.menu_id AND m.key = 'assets'
CROSS JOIN menus n
CROSS JOIN LATERAL (
  SELECT EXISTS (SELECT 1 FROM role_permissions r JOIN menus rm ON rm.id = r.menu_id AND rm.key = 'roles'
                 WHERE r.role_id = rp.role_id AND r.can_update) AS manage
) g
WHERE n.key = 'models'
ON CONFLICT (role_id, menu_id) DO NOTHING;
