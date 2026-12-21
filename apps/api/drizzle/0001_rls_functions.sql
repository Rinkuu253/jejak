-- Row level security, SQL functions, triggers and views from the Jejak ERD.
-- Each request runs in a transaction that sets app.unit_id / app.all_units / app.user_id (SET LOCAL).

CREATE OR REPLACE FUNCTION app_unit_id() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.unit_id', true), '')::uuid
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_all_units() RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT coalesce(current_setting('app.all_units', true), '') = 'true'
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_user_id() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.user_id', true), '')::uuid
$$;
--> statement-breakpoint

-- ---------------------------------------------------------------- RLS: unit_isolation on every table with unit_id
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'users', 'assets', 'asset_events', 'attachments', 'audits', 'audit_items', 'document_sequences', 'documents',
    'pm_campaigns', 'pm_schedules', 'pm_revisions', 'device_reports', 'pm_results', 'pm_findings', 'kb_feedback'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY unit_isolation ON %I USING (app_all_units() OR unit_id = app_unit_id()) '
      'WITH CHECK (app_all_units() OR unit_id = app_unit_id())', t);
  END LOOP;
END $$;
--> statement-breakpoint

-- ---------------------------------------------------------------- Login (unit is unknown before login)
CREATE OR REPLACE FUNCTION find_login(p_login text)
RETURNS TABLE (
  id uuid, unit_id uuid, role_id uuid, full_name text, username text, password_hash text,
  is_active boolean, unit_active boolean, all_units boolean, failed_logins int, locked_until timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT u.id, u.unit_id, u.role_id, u.full_name, u.username::text, u.password_hash,
         u.is_active, un.is_active, r.all_units, u.failed_logins, u.locked_until
  FROM users u
  JOIN units un ON un.id = u.unit_id
  JOIN roles r ON r.id = u.role_id
  WHERE u.username = p_login::citext OR u.email = p_login::citext
  LIMIT 1
$$;
--> statement-breakpoint

-- 5 wrong passwords in a row lock the account for 15 minutes.
CREATE OR REPLACE FUNCTION login_attempt(p_user uuid, p_ok boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF p_ok THEN
    UPDATE users SET failed_logins = 0, locked_until = NULL, last_login_at = now() WHERE id = p_user;
  ELSE
    UPDATE users
    SET failed_logins = CASE WHEN failed_logins + 1 >= 5 THEN 0 ELSE failed_logins + 1 END,
        locked_until  = CASE WHEN failed_logins + 1 >= 5 THEN now() + interval '15 minutes' ELSE locked_until END
    WHERE id = p_user;
  END IF;
END $$;
--> statement-breakpoint

-- Everything a request needs to build its session; NULL row when the account may not be used.
CREATE OR REPLACE FUNCTION find_session(p_user uuid)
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
    AND (u.locked_until IS NULL OR u.locked_until < now())
    AND (un.is_active OR r.all_units)
$$;
--> statement-breakpoint

-- ---------------------------------------------------------------- Documents
-- BAST/BFA/2026/11/0001: running number per unit + prefix + month.
CREATE OR REPLACE FUNCTION next_doc_number(p_unit uuid, p_prefix text, p_date date) RETURNS text
LANGUAGE plpgsql AS $$
DECLARE
  v_code text;
  v_no int;
BEGIN
  SELECT code INTO v_code FROM units WHERE id = p_unit;
  IF v_code IS NULL THEN
    RAISE EXCEPTION 'Unit tidak ditemukan';
  END IF;
  INSERT INTO document_sequences AS s (unit_id, prefix, year, month, last_no)
  VALUES (p_unit, p_prefix, extract(year FROM p_date)::int, extract(month FROM p_date)::int, 1)
  ON CONFLICT (unit_id, prefix, year, month) DO UPDATE SET last_no = s.last_no + 1
  RETURNING last_no INTO v_no;
  RETURN format('%s/%s/%s/%s/%s', p_prefix, v_code, to_char(p_date, 'YYYY'), to_char(p_date, 'MM'), lpad(v_no::text, 4, '0'));
END $$;
--> statement-breakpoint

-- A signed scan marks its document complete, and the event's doc_status with it.
CREATE OR REPLACE FUNCTION complete_document_on_scan() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE documents SET status = 'complete', completed_at = coalesce(completed_at, now())
  WHERE id = NEW.document_id AND status <> 'complete';
  UPDATE asset_events e SET doc_status = 'complete'
  FROM documents d
  WHERE d.id = NEW.document_id AND e.id = d.event_id AND e.doc_status <> 'complete';
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER complete_document_on_scan
AFTER INSERT ON attachments
FOR EACH ROW WHEN (NEW.kind = 'signed_scan' AND NEW.document_id IS NOT NULL)
EXECUTE FUNCTION complete_document_on_scan();
--> statement-breakpoint

-- ---------------------------------------------------------------- Append-only history
CREATE OR REPLACE FUNCTION asset_events_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Riwayat aset tidak bisa dihapus. Buat catatan koreksi.';
  END IF;
  IF (to_jsonb(NEW) - 'doc_status') IS DISTINCT FROM (to_jsonb(OLD) - 'doc_status') THEN
    RAISE EXCEPTION 'Riwayat aset tidak bisa diubah. Buat catatan koreksi.';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER asset_events_append_only
BEFORE UPDATE OR DELETE ON asset_events
FOR EACH ROW EXECUTE FUNCTION asset_events_append_only();
--> statement-breakpoint

CREATE OR REPLACE FUNCTION kb_versions_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Versi panduan tidak bisa diubah. Terbitkan versi baru lewat kb_publish().';
END $$;
--> statement-breakpoint
CREATE TRIGGER kb_versions_append_only
BEFORE UPDATE OR DELETE ON kb_versions
FOR EACH ROW EXECUTE FUNCTION kb_versions_append_only();
--> statement-breakpoint

-- ---------------------------------------------------------------- Assets
-- Main path for changing PIC / unit. p_pic NULL = return to stock.
-- Extra params (with defaults) let the app pass location/condition/accessories in the same event.
CREATE OR REPLACE FUNCTION asset_assign(
  p_asset uuid,
  p_pic uuid,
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
  v_pic_unit uuid;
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

  IF p_pic IS NOT NULL THEN
    SELECT unit_id, full_name INTO v_pic_unit, v_pic_name FROM users WHERE id = p_pic AND is_active;
    IF v_pic_unit IS NULL THEN
      RAISE EXCEPTION 'Penerima tidak ditemukan atau sudah nonaktif';
    END IF;
    v_type := 'handover';
    v_status := 'in_use';
    v_unit := coalesce(p_unit, v_pic_unit);
  ELSE
    v_type := 'return';
    v_status := 'available';
    v_unit := coalesce(p_unit, a.unit_id);
  END IF;

  v_loc  := CASE WHEN p_changes ? 'location' THEN p_changes->>'location'
                 WHEN p_pic IS NULL THEN 'Gudang IT' ELSE a.location END;
  v_cond := CASE WHEN p_changes ? 'condition' THEN p_changes->>'condition' ELSE a.condition END;
  v_acc  := CASE WHEN p_changes ? 'accessories' THEN p_changes->>'accessories' ELSE a.accessories END;
  SELECT full_name INTO v_old_pic_name FROM users WHERE id = a.pic_user_id;

  IF a.status IS DISTINCT FROM v_status THEN
    b := b || jsonb_build_object('status', a.status);   af := af || jsonb_build_object('status', v_status);
  END IF;
  IF a.pic_user_id IS DISTINCT FROM p_pic THEN
    b := b || jsonb_build_object('pic_user_id', a.pic_user_id, 'pic_name', v_old_pic_name);
    af := af || jsonb_build_object('pic_user_id', p_pic, 'pic_name', v_pic_name);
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
  SET status = v_status, pic_user_id = p_pic, unit_id = v_unit, location = v_loc, condition = v_cond,
      accessories = v_acc, updated_by = p_by, updated_at = now()
  WHERE id = a.id;

  RETURN v_event;
END $$;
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
  UPDATE assets a SET parent_asset_number = trim(i.parent_asset_number)
  FROM asset_master_import i
  WHERE a.asset_number = trim(i.asset_number)
    AND nullif(trim(i.parent_asset_number), '') IS NOT NULL
    AND EXISTS (SELECT 1 FROM assets p WHERE p.asset_number = trim(i.parent_asset_number));

  DELETE FROM asset_master_import;
  RETURN QUERY SELECT n_ins, n_upd, n_skip;
END $$;
--> statement-breakpoint

-- ---------------------------------------------------------------- Preventive maintenance
-- Spreads one schedule per asset over working days (Mon–Fri, not a holiday), p_per_day per day.
CREATE OR REPLACE FUNCTION pm_generate(p_campaign uuid, p_per_day int) RETURNS int
LANGUAGE plpgsql AS $$
DECLARE
  c pm_campaigns%ROWTYPE;
  r record;
  v_day date;
  v_slot int := 0;
  v_tpl uuid;
  n int := 0;
BEGIN
  SELECT * INTO c FROM pm_campaigns WHERE id = p_campaign;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kampanye maintenance tidak ditemukan';
  END IF;
  IF p_per_day IS NULL OR p_per_day < 1 THEN
    RAISE EXCEPTION 'Jumlah per hari minimal 1';
  END IF;

  v_day := c.start_date;
  FOR r IN
    SELECT a.id, a.asset_group
    FROM assets a
    WHERE a.unit_id = c.unit_id
      AND a.status NOT IN ('lost', 'disposed')
      AND NOT EXISTS (SELECT 1 FROM pm_schedules s WHERE s.campaign_id = c.id AND s.asset_id = a.id)
    ORDER BY a.location NULLS LAST, a.asset_number
  LOOP
    SELECT t.id INTO v_tpl
    FROM pm_checklist_templates t
    WHERE t.is_active AND (t.asset_group = r.asset_group OR t.asset_group IS NULL)
    ORDER BY (t.asset_group IS NULL)
    LIMIT 1;
    CONTINUE WHEN v_tpl IS NULL;

    IF v_slot >= p_per_day THEN
      v_day := v_day + 1;
      v_slot := 0;
    END IF;
    WHILE extract(isodow FROM v_day) > 5 OR v_day = ANY (c.holidays) LOOP
      v_day := v_day + 1;
    END LOOP;
    IF v_day > c.end_date THEN
      RAISE EXCEPTION 'Kapasitas % aset per hari tidak cukup sampai %', p_per_day, c.end_date;
    END IF;

    INSERT INTO pm_schedules (unit_id, campaign_id, asset_id, template_id, due_date, window_start, window_end)
    VALUES (c.unit_id, c.id, r.id, v_tpl, v_day,
            greatest(c.start_date, v_day - c.window_days), least(c.end_date, v_day + c.window_days));
    v_slot := v_slot + 1;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;
--> statement-breakpoint

-- The only way to move a PM appointment. Changes asked by IT ('it') don't count toward max_revisions.
CREATE OR REPLACE FUNCTION pm_reschedule(p_schedule uuid, p_new_at timestamptz, p_requested_by text, p_reason text, p_by uuid)
RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  s pm_schedules%ROWTYPE;
  c pm_campaigns%ROWTYPE;
  v_day date;
  v_counted boolean;
BEGIN
  SELECT * INTO s FROM pm_schedules WHERE id = p_schedule FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Jadwal maintenance tidak ditemukan';
  END IF;
  SELECT * INTO c FROM pm_campaigns WHERE id = s.campaign_id;
  IF s.status IN ('done', 'cancelled') THEN
    RAISE EXCEPTION 'Jadwal sudah selesai atau dibatalkan';
  END IF;

  v_day := (p_new_at AT TIME ZONE 'Asia/Jakarta')::date;
  IF v_day < s.window_start OR v_day > s.window_end THEN
    RAISE EXCEPTION 'Tanggal baru harus di antara % dan %', s.window_start, s.window_end;
  END IF;
  IF extract(isodow FROM v_day) > 5 OR v_day = ANY (c.holidays) THEN
    RAISE EXCEPTION 'Tanggal baru jatuh di akhir pekan atau hari libur';
  END IF;

  v_counted := p_requested_by <> 'it';
  IF v_counted AND s.revision_count >= c.max_revisions THEN
    RAISE EXCEPTION 'Batas ganti jadwal (% kali) sudah tercapai', c.max_revisions;
  END IF;

  INSERT INTO pm_revisions (unit_id, schedule_id, old_at, new_at, requested_by, counted, reason, created_by)
  VALUES (s.unit_id, s.id, s.planned_at, p_new_at, p_requested_by, v_counted, p_reason, p_by);

  UPDATE pm_schedules
  SET planned_at = p_new_at,
      revision_count = revision_count + CASE WHEN v_counted THEN 1 ELSE 0 END,
      status = CASE WHEN status = 'overdue' THEN 'planned' ELSE status END,
      updated_at = now()
  WHERE id = s.id;
END $$;
--> statement-breakpoint

-- ---------------------------------------------------------------- Knowledge base
CREATE OR REPLACE FUNCTION kb_publish(p_article uuid, p_payload jsonb, p_change_note text, p_by uuid) RETURNS uuid
LANGUAGE plpgsql AS $$
DECLARE
  v_no int;
  v_id uuid;
BEGIN
  PERFORM 1 FROM kb_articles WHERE id = p_article FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Panduan tidak ditemukan';
  END IF;
  IF coalesce(trim(p_change_note), '') = '' THEN
    RAISE EXCEPTION 'Catatan perubahan wajib diisi';
  END IF;
  IF coalesce(trim(p_payload->>'summary'), '') = '' THEN
    RAISE EXCEPTION 'Ringkasan panduan wajib diisi';
  END IF;

  SELECT coalesce(max(version), 0) + 1 INTO v_no FROM kb_versions WHERE article_id = p_article;
  INSERT INTO kb_versions (article_id, version, summary, steps, pass_criteria, fail_criteria, fail_action,
    default_follow_up, est_minutes, body_md, language, change_note, created_by)
  VALUES (p_article, v_no, trim(p_payload->>'summary'), coalesce(p_payload->'steps', '[]'::jsonb),
    p_payload->>'pass_criteria', p_payload->>'fail_criteria', p_payload->>'fail_action',
    p_payload->>'default_follow_up', nullif(p_payload->>'est_minutes', '')::int, p_payload->>'body_md',
    coalesce(p_payload->>'language', 'id'), trim(p_change_note), p_by)
  RETURNING id INTO v_id;

  UPDATE kb_articles SET current_version_id = v_id, status = 'published', updated_at = now() WHERE id = p_article;
  RETURN v_id;
END $$;
--> statement-breakpoint

-- Published guides + PM findings as text + metadata, ready to embed. security_invoker keeps RLS on pm_findings.
CREATE VIEW kb_corpus WITH (security_invoker = true) AS
SELECT
  'kb_version'::text AS source_type,
  v.id AS source_id,
  concat_ws(E'\n\n',
    a.title,
    v.summary,
    (SELECT string_agg(coalesce(s.e->>'n', s.ord::text) || '. ' || (s.e->>'text'), E'\n' ORDER BY s.ord)
       FROM jsonb_array_elements(v.steps) WITH ORDINALITY AS s(e, ord)),
    'Lulus: ' || v.pass_criteria,
    'Gagal: ' || v.fail_criteria,
    'Tindakan: ' || v.fail_action,
    v.body_md) AS content,
  jsonb_build_object('article_id', a.id, 'slug', a.slug, 'kind', a.kind, 'title', a.title, 'version', v.version,
    'asset_groups', a.asset_groups, 'os', a.os, 'tags', a.tags, 'language', v.language) AS metadata
FROM kb_articles a
JOIN kb_versions v ON v.id = a.current_version_id
WHERE a.status = 'published' AND a.ai_usable
UNION ALL
SELECT
  'finding'::text,
  f.id,
  concat_ws(E'\n\n',
    f.description,
    'Nilai: ' || f.observed_value,
    'Penyebab: ' || f.root_cause,
    'Tindakan: ' || f.action_taken,
    'Part diganti: ' || f.part_replaced,
    'Hasil: ' || f.outcome),
  jsonb_build_object('schedule_id', f.schedule_id, 'item_id', f.item_id, 'asset_group', a2.asset_group,
    'follow_up', f.follow_up, 'unit_id', f.unit_id)
FROM pm_findings f
JOIN pm_schedules s ON s.id = f.schedule_id
JOIN assets a2 ON a2.id = s.asset_id;
--> statement-breakpoint

COMMENT ON TABLE kb_chunks IS 'Chunks for AI search. Add "embedding vector(n)" once pgvector is enabled.';
