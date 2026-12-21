-- Parent asset by UUID instead of by asset number (Mat, 21 Dec 2026: links between records use ids;
-- the asset number is only a unique label, so it can change without breaking anything).
ALTER TABLE "assets" ADD COLUMN "parent_asset_id" uuid;
--> statement-breakpoint
UPDATE "assets" a SET "parent_asset_id" = p."id" FROM "assets" p WHERE p."asset_number" = a."parent_asset_number";
--> statement-breakpoint
ALTER TABLE "assets" DROP CONSTRAINT "assets_parent_fk";
--> statement-breakpoint
ALTER TABLE "assets" DROP COLUMN "parent_asset_number";
--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_parent_fk" FOREIGN KEY ("parent_asset_id") REFERENCES "public"."assets"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "assets_parent_idx" ON "assets" USING btree ("parent_asset_id");
--> statement-breakpoint

-- Moves rows from asset_master_import into assets (insert / update / skip), then empties the import table.
CREATE OR REPLACE FUNCTION import_asset_master(p_by uuid)
RETURNS TABLE (inserted int, updated int, skipped int)
LANGUAGE plpgsql AS $$
DECLARE
  r asset_master_import%ROWTYPE;
  v_number text;
  v_unit uuid;
  v_id uuid;
  v_spec jsonb;
  v_crit text;
  v_nbv numeric;
  n_ins int := 0;
  n_upd int := 0;
  n_skip int := 0;
BEGIN
  FOR r IN SELECT * FROM asset_master_import LOOP
    v_number := nullif(trim(r.asset_number), '');
    v_unit := NULL;
    SELECT u.id INTO v_unit FROM units u WHERE u.code = upper(trim(r.unit_code));
    IF v_number IS NULL OR v_unit IS NULL
       OR (app_unit_id() IS NOT NULL AND NOT app_all_units() AND v_unit <> app_unit_id()) THEN
      n_skip := n_skip + 1;
      CONTINUE;
    END IF;

    v_spec := jsonb_strip_nulls(jsonb_build_object(
      'machine_id', nullif(trim(r.machine_id), ''),
      'machine_device_name', nullif(trim(r.machine_device_name), ''),
      'manufacture', nullif(trim(r.manufacture), ''),
      'room_location', nullif(trim(r.room_location), ''),
      'machine_device_type', nullif(trim(r.machine_device_type), ''),
      'machine_device_sn', nullif(trim(r.machine_device_sn), ''),
      'manufacturer_year', nullif(trim(r.manufacturer_year), ''),
      'start_using_year', nullif(trim(r.start_using_year), ''),
      'spec_status', nullif(trim(r.spec_status), ''),
      'capacity', nullif(trim(r.capacity), ''),
      'line_produksi', nullif(trim(r.line_produksi), ''),
      'message', nullif(trim(r.message), ''),
      'fa_number', nullif(trim(r.fa_number), '')
    ));
    v_crit := CASE WHEN initcap(trim(r.asset_criticality)) IN ('Low', 'Medium', 'High') THEN initcap(trim(r.asset_criticality)) END;
    v_nbv := CASE WHEN replace(trim(r.net_book_value), ',', '') ~ '^-?[0-9]+(\.[0-9]+)?$'
                  THEN replace(trim(r.net_book_value), ',', '')::numeric END;

    UPDATE assets SET
      area = nullif(trim(r.area), ''),
      owning_department = nullif(trim(r.owning_department), ''),
      asset_group = nullif(trim(r.asset_group), ''),
      wip_accounting_class = nullif(trim(r.wip_accounting_class), ''),
      opm_number = nullif(trim(r.opm_number), ''),
      fa_asset_number = nullif(trim(r.fa_asset_number), ''),
      description = nullif(trim(r.asset_description), ''),
      serial_number = nullif(trim(r.serial_number), ''),
      criticality = v_crit,
      net_book_value = v_nbv,
      spec = v_spec,
      master_synced_at = now(),
      updated_by = p_by,
      updated_at = now()
    WHERE asset_number = v_number
    RETURNING id INTO v_id;

    IF FOUND THEN
      n_upd := n_upd + 1;
    ELSE
      BEGIN
        INSERT INTO assets (unit_id, asset_number, area, owning_department, asset_group, wip_accounting_class, opm_number,
          fa_asset_number, description, serial_number, criticality, net_book_value, spec, master_synced_at, status,
          created_by, updated_by)
        VALUES (v_unit, v_number, nullif(trim(r.area), ''), nullif(trim(r.owning_department), ''),
          nullif(trim(r.asset_group), ''), nullif(trim(r.wip_accounting_class), ''), nullif(trim(r.opm_number), ''),
          nullif(trim(r.fa_asset_number), ''), nullif(trim(r.asset_description), ''), nullif(trim(r.serial_number), ''),
          v_crit, v_nbv, v_spec, now(), 'available', p_by, p_by)
        RETURNING id INTO v_id;
        INSERT INTO asset_events (asset_id, unit_id, event_type, occurred_at, after_state, note, created_by)
        VALUES (v_id, v_unit, 'register', now(), jsonb_build_object('status', 'available'), 'Masuk dari data master aset', p_by);
        n_ins := n_ins + 1;
      EXCEPTION WHEN unique_violation THEN
        -- The number exists in a unit this session cannot see.
        n_skip := n_skip + 1;
      END;
    END IF;
  END LOOP;

  -- Parents may appear later in the file than their children, so link them in a second pass.
  -- The file names the parent by number; the link is stored as the parent's id.
  UPDATE assets a SET parent_asset_id = p.id
  FROM asset_master_import i
  JOIN assets p ON p.asset_number = trim(i.parent_asset_number)
  WHERE a.asset_number = trim(i.asset_number)
    AND nullif(trim(i.parent_asset_number), '') IS NOT NULL
    AND p.id <> a.id;

  DELETE FROM asset_master_import;
  RETURN QUERY SELECT n_ins, n_upd, n_skip;
END $$;
