CREATE TABLE "email_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"address" text NOT NULL,
	"kind" text DEFAULT 'personal' NOT NULL,
	"employee_id" uuid,
	"is_active" boolean DEFAULT true NOT NULL,
	"note" text,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "email_accounts_kind_check" CHECK ("email_accounts"."kind" in ('personal', 'shared')),
	CONSTRAINT "email_accounts_owner_check" CHECK ("email_accounts"."kind" = 'shared' or "email_accounts"."employee_id" is not null)
);
--> statement-breakpoint
CREATE TABLE "employees" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"full_name" text NOT NULL,
	"employee_no" text,
	"department" text,
	"job_title" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"user_id" uuid,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "employees_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
ALTER TABLE "assets" ADD COLUMN "employee_id" uuid;--> statement-breakpoint
ALTER TABLE "email_accounts" ADD CONSTRAINT "email_accounts_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_accounts" ADD CONSTRAINT "email_accounts_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_accounts" ADD CONSTRAINT "email_accounts_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_accounts" ADD CONSTRAINT "email_accounts_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employees" ADD CONSTRAINT "employees_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "employees" ADD CONSTRAINT "employees_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "email_accounts_address" ON "email_accounts" USING btree (lower("address"));--> statement-breakpoint
CREATE INDEX "email_accounts_unit_idx" ON "email_accounts" USING btree ("unit_id");--> statement-breakpoint
CREATE INDEX "email_accounts_employee_idx" ON "email_accounts" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "employees_unit_name" ON "employees" USING btree ("unit_id",lower("full_name"));--> statement-breakpoint
CREATE UNIQUE INDEX "employees_unit_no" ON "employees" USING btree ("unit_id",lower("employee_no"));--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assets_employee_idx" ON "assets" USING btree ("employee_id");--> statement-breakpoint

-- ---------------------------------------------------------------- row level security
ALTER TABLE employees ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY unit_isolation ON employees
  USING (app_all_units() OR unit_id = app_unit_id())
  WITH CHECK (app_all_units() OR unit_id = app_unit_id());
--> statement-breakpoint
ALTER TABLE email_accounts ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY unit_isolation ON email_accounts
  USING (app_all_units() OR unit_id = app_unit_id())
  WITH CHECK (app_all_units() OR unit_id = app_unit_id());
--> statement-breakpoint
-- Read only: a unit also sees people from other units who hold one of its assets or emails, so the holder's name never
-- goes missing. The policies of assets and email_accounts apply inside the subqueries.
CREATE POLICY holds_something_here ON employees FOR SELECT
  USING (EXISTS (SELECT 1 FROM assets a WHERE a.employee_id = employees.id)
      OR EXISTS (SELECT 1 FROM email_accounts m WHERE m.employee_id = employees.id));
--> statement-breakpoint

-- ---------------------------------------------------------------- holders so far become employees
-- Accounts that hold, or once held, an asset.
INSERT INTO employees (unit_id, full_name, department, is_active, user_id)
SELECT u.unit_id, regexp_replace(trim(u.full_name), '\s+', ' ', 'g'), nullif(trim(u.department), ''), u.is_active, u.id
FROM users u
WHERE EXISTS (SELECT 1 FROM assets a WHERE a.pic_user_id = u.id)
   OR EXISTS (SELECT 1 FROM asset_events e WHERE u.id::text IN (e.after_state->>'pic_user_id', e.before_state->>'pic_user_id'));
--> statement-breakpoint
UPDATE assets a SET employee_id = e.id FROM employees e WHERE e.user_id = a.pic_user_id;
--> statement-breakpoint
-- Typed names: one employee per name and unit. A name that fits exactly one account holder in the unit is that person;
-- when it fits several we don't guess, and keep it as a separate employee to sort out by hand.
INSERT INTO employees (unit_id, full_name, note)
SELECT DISTINCT ON (t.unit_id, lower(t.name)) t.unit_id, t.name,
  CASE WHEN t.twins > 1 THEN 'Dari nama yang diketik di aset. Ada karyawan lain bernama sama; gabungkan kalau orangnya sama.' END
FROM (
  SELECT a.unit_id, n.name,
    (SELECT count(*) FROM employees e WHERE e.unit_id = a.unit_id AND lower(e.full_name) = lower(n.name)) AS twins
  FROM assets a
  CROSS JOIN LATERAL (SELECT regexp_replace(trim(a.pic_name), '\s+', ' ', 'g') AS name) n
  WHERE a.employee_id IS NULL AND n.name <> ''
) t
WHERE t.twins <> 1
ORDER BY t.unit_id, lower(t.name), t.name;
--> statement-breakpoint
UPDATE assets a
SET employee_id = (
  SELECT e.id FROM employees e
  WHERE e.unit_id = a.unit_id AND lower(e.full_name) = lower(regexp_replace(trim(a.pic_name), '\s+', ' ', 'g'))
  ORDER BY (e.user_id IS NULL) DESC LIMIT 1
)
WHERE a.employee_id IS NULL AND trim(a.pic_name) <> '';
--> statement-breakpoint

-- ---------------------------------------------------------------- asset_assign: the holder is an employee
-- p_employee null = back to stock. The asset stays in its unit unless p_unit says otherwise.
DROP FUNCTION asset_assign(uuid, uuid, uuid, text, uuid, jsonb, timestamptz, text, text, text);
--> statement-breakpoint
CREATE FUNCTION asset_assign(
  p_asset uuid,
  p_employee uuid,
  p_by uuid,
  p_note text DEFAULT NULL,
  p_unit uuid DEFAULT NULL,
  p_changes jsonb DEFAULT '{}'::jsonb,
  p_occurred_at timestamptz DEFAULT now(),
  p_ticket text DEFAULT NULL,
  p_doc_status text DEFAULT 'not_required'
) RETURNS uuid
LANGUAGE plpgsql AS $$
DECLARE
  a assets%ROWTYPE;
  v_pic_name text;
  v_old_pic_name text;
  v_type text;
  v_status text;
  v_unit uuid;
  v_loc text;
  v_cond text;
  v_acc text;
  b jsonb := '{}'::jsonb;
  af jsonb := '{}'::jsonb;
  v_event uuid;
BEGIN
  SELECT * INTO a FROM assets WHERE id = p_asset FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Aset tidak ditemukan';
  END IF;
  -- Flow guard: a disposed asset is closed; a lost one may only come back to stock (found again).
  IF a.status = 'disposed' THEN
    RAISE EXCEPTION 'Aset ini sudah dihapuskan. Riwayatnya hanya bisa dikoreksi.';
  END IF;
  IF a.status = 'lost' AND p_employee IS NOT NULL THEN
    RAISE EXCEPTION 'Aset ini tercatat hilang. Catat dulu pengembalian (ditemukan) sebelum diserahterimakan.';
  END IF;

  IF p_employee IS NOT NULL THEN
    -- The same (by now inactive) person may keep it, e.g. when it comes back from repair.
    SELECT full_name INTO v_pic_name FROM employees WHERE id = p_employee AND (is_active OR id = a.employee_id);
    IF v_pic_name IS NULL THEN
      RAISE EXCEPTION 'Penerima tidak ditemukan atau sudah nonaktif';
    END IF;
    v_type := 'handover';
    v_status := 'in_use';
    v_unit := coalesce(p_unit, a.unit_id);
  ELSE
    v_type := 'return';
    v_status := 'available';
    v_unit := coalesce(p_unit, a.unit_id);
  END IF;

  v_loc  := CASE WHEN p_changes ? 'location' THEN p_changes->>'location'
                 WHEN v_type = 'return' THEN 'Gudang IT' ELSE a.location END;
  v_cond := CASE WHEN p_changes ? 'condition' THEN p_changes->>'condition' ELSE a.condition END;
  v_acc  := CASE WHEN p_changes ? 'accessories' THEN p_changes->>'accessories' ELSE a.accessories END;
  SELECT full_name INTO v_old_pic_name FROM employees WHERE id = a.employee_id;

  IF a.status IS DISTINCT FROM v_status THEN
    b := b || jsonb_build_object('status', a.status);   af := af || jsonb_build_object('status', v_status);
  END IF;
  -- A handover always names its holder, also when it goes back to the same person: the document reads it from here.
  IF v_type = 'handover' OR a.employee_id IS NOT NULL THEN
    b := b || jsonb_build_object('employee_id', a.employee_id, 'pic_name', v_old_pic_name);
    af := af || jsonb_build_object('employee_id', p_employee, 'pic_name', v_pic_name);
  END IF;
  IF a.location IS DISTINCT FROM v_loc THEN
    b := b || jsonb_build_object('location', a.location); af := af || jsonb_build_object('location', v_loc);
  END IF;
  IF a.condition IS DISTINCT FROM v_cond THEN
    b := b || jsonb_build_object('condition', a.condition); af := af || jsonb_build_object('condition', v_cond);
  END IF;
  IF a.accessories IS DISTINCT FROM v_acc THEN
    b := b || jsonb_build_object('accessories', a.accessories); af := af || jsonb_build_object('accessories', v_acc);
  END IF;
  IF a.unit_id IS DISTINCT FROM v_unit THEN
    b := b || jsonb_build_object('unit_id', a.unit_id); af := af || jsonb_build_object('unit_id', v_unit);
  END IF;

  INSERT INTO asset_events (asset_id, unit_id, event_type, occurred_at, before_state, after_state, note, ticket_no, doc_status, created_by)
  VALUES (a.id, v_unit, v_type, p_occurred_at, nullif(b, '{}'::jsonb), nullif(af, '{}'::jsonb), p_note, p_ticket, p_doc_status, p_by)
  RETURNING id INTO v_event;

  UPDATE assets
  SET status = v_status, employee_id = p_employee, unit_id = v_unit, location = v_loc, condition = v_cond,
      accessories = v_acc, updated_by = p_by, updated_at = now()
  WHERE id = a.id;

  RETURN v_event;
END $$;
--> statement-breakpoint

-- ---------------------------------------------------------------- menus
-- New menus are off for existing roles: give them what the role may already do with assets.
INSERT INTO menus (key, label, group_label, sort_order, actions)
VALUES ('email', 'Database email', 'Aset', 48, ARRAY['view', 'create', 'update', 'delete']),
       ('employees', 'Karyawan', 'Master data', 65, ARRAY['view', 'create', 'update', 'delete'])
ON CONFLICT (key) DO NOTHING;
--> statement-breakpoint
INSERT INTO role_permissions (role_id, menu_id, can_view, can_create, can_update, can_delete)
SELECT rp.role_id, n.id, rp.can_view, rp.can_create, rp.can_update, rp.can_delete
FROM role_permissions rp
JOIN menus m ON m.id = rp.menu_id AND m.key = 'assets'
CROSS JOIN menus n
WHERE n.key IN ('email', 'employees')
ON CONFLICT (role_id, menu_id) DO NOTHING;
