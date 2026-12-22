CREATE TABLE "license_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"license_id" uuid NOT NULL,
	"asset_id" uuid,
	"employee_id" uuid,
	"email_id" uuid,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "license_assignments_asset" UNIQUE("license_id","asset_id"),
	CONSTRAINT "license_assignments_employee" UNIQUE("license_id","employee_id"),
	CONSTRAINT "license_assignments_email" UNIQUE("license_id","email_id"),
	CONSTRAINT "license_assignments_target_check" CHECK (num_nonnulls("license_assignments"."asset_id", "license_assignments"."employee_id", "license_assignments"."email_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "licenses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"name" text NOT NULL,
	"vendor" text,
	"category" text NOT NULL,
	"target" text NOT NULL,
	"seats" integer NOT NULL,
	"start_date" date,
	"expires_at" date,
	"contract_no" text,
	"note" text,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "licenses_category_check" CHECK ("licenses"."category" in ('software', 'email')),
	CONSTRAINT "licenses_target_check" CHECK ("licenses"."target" in ('asset', 'employee', 'email')),
	CONSTRAINT "licenses_email_target_check" CHECK (("licenses"."category" = 'email') = ("licenses"."target" = 'email')),
	CONSTRAINT "licenses_seats_check" CHECK ("licenses"."seats" > 0)
);
--> statement-breakpoint
ALTER TABLE "license_assignments" ADD CONSTRAINT "license_assignments_license_id_licenses_id_fk" FOREIGN KEY ("license_id") REFERENCES "public"."licenses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "license_assignments" ADD CONSTRAINT "license_assignments_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "license_assignments" ADD CONSTRAINT "license_assignments_employee_id_employees_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employees"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "license_assignments" ADD CONSTRAINT "license_assignments_email_id_email_accounts_id_fk" FOREIGN KEY ("email_id") REFERENCES "public"."email_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "license_assignments" ADD CONSTRAINT "license_assignments_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "licenses" ADD CONSTRAINT "licenses_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "licenses" ADD CONSTRAINT "licenses_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "licenses" ADD CONSTRAINT "licenses_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "license_assignments_asset_idx" ON "license_assignments" USING btree ("asset_id");--> statement-breakpoint
CREATE INDEX "license_assignments_employee_idx" ON "license_assignments" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "license_assignments_email_idx" ON "license_assignments" USING btree ("email_id");--> statement-breakpoint
CREATE INDEX "licenses_unit_idx" ON "licenses" USING btree ("unit_id");--> statement-breakpoint

ALTER TABLE licenses ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY unit_isolation ON licenses
  USING (app_all_units() OR unit_id = app_unit_id())
  WITH CHECK (app_all_units() OR unit_id = app_unit_id());
--> statement-breakpoint
-- Follows the licence, whose own policy applies in the subquery.
ALTER TABLE license_assignments ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY license_visible ON license_assignments
  USING (EXISTS (SELECT 1 FROM licenses l WHERE l.id = license_id))
  WITH CHECK (EXISTS (SELECT 1 FROM licenses l WHERE l.id = license_id));
--> statement-breakpoint
-- As for assets and emails: a unit sees the name of someone from another unit who uses one of its licences.
CREATE POLICY uses_license_here ON employees FOR SELECT
  USING (EXISTS (SELECT 1 FROM license_assignments s WHERE s.employee_id = employees.id));
--> statement-breakpoint

-- New menus are off for existing roles: give them what the role may already do with assets.
INSERT INTO menus (key, label, group_label, sort_order, actions)
VALUES ('licenses', 'Lisensi', 'Aset', 49, ARRAY['view', 'create', 'update', 'delete'])
ON CONFLICT (key) DO NOTHING;
--> statement-breakpoint
INSERT INTO role_permissions (role_id, menu_id, can_view, can_create, can_update, can_delete)
SELECT rp.role_id, n.id, rp.can_view, rp.can_create, rp.can_update, rp.can_delete
FROM role_permissions rp
JOIN menus m ON m.id = rp.menu_id AND m.key = 'assets'
CROSS JOIN menus n
WHERE n.key = 'licenses'
ON CONFLICT (role_id, menu_id) DO NOTHING;
