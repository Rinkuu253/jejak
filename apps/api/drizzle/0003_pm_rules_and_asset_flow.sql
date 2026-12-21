-- Checklist locked per schedule, PM rescheduling rules (escalation, overdue) and asset flow guards.

-- ---------------------------------------------------------------- pm_schedule_items: RLS like every unit table
ALTER TABLE pm_schedule_items ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY unit_isolation ON pm_schedule_items USING (app_all_units() OR unit_id = app_unit_id())
  WITH CHECK (app_all_units() OR unit_id = app_unit_id());
--> statement-breakpoint

-- Backfill existing schedules: the template's active items, plus any item that already has a result or finding
-- (best effort: labels are today's, since older ones were never kept).
INSERT INTO pm_schedule_items (unit_id, schedule_id, item_id, sort_order, item_group, label, check_type, auto_key)
SELECT DISTINCT ON (s.id, i.id) s.unit_id, s.id, i.id, i.sort_order, i.item_group, i.label, i.check_type, i.auto_key
FROM pm_schedules s
JOIN pm_checklist_items i ON i.template_id = s.template_id
WHERE i.is_active
   OR EXISTS (SELECT 1 FROM pm_results r WHERE r.schedule_id = s.id AND r.item_id = i.id)
   OR EXISTS (SELECT 1 FROM pm_findings f WHERE f.schedule_id = s.id AND f.item_id = i.id)
ON CONFLICT DO NOTHING;
--> statement-breakpoint

-- ---------------------------------------------------------------- pm_generate: also snapshots the checklist
CREATE OR REPLACE FUNCTION pm_generate(p_campaign uuid, p_per_day int) RETURNS int
LANGUAGE plpgsql AS $$
DECLARE
  c pm_campaigns%ROWTYPE;
  r record;
  v_day date;
  v_slot int := 0;
  v_tpl uuid;
  v_sched uuid;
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
            greatest(c.start_date, v_day - c.window_days), least(c.end_date, v_day + c.window_days))
    RETURNING id INTO v_sched;
    -- Lock the checklist for this schedule: later template edits don't touch it.
    INSERT INTO pm_schedule_items (unit_id, schedule_id, item_id, sort_order, item_group, label, check_type, auto_key)
    SELECT c.unit_id, v_sched, i.id, i.sort_order, i.item_group, i.label, i.check_type, i.auto_key
    FROM pm_checklist_items i
    WHERE i.template_id = v_tpl AND i.is_active;
    v_slot := v_slot + 1;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;
--> statement-breakpoint

-- ---------------------------------------------------------------- pm_reschedule
-- requested_by:
--   user / no_show  counted toward max_revisions.
--   it              not counted, reason required (after the first agreed date).
--   escalation      only once the limit is reached: final date set by IT after escalation, reason required;
--                   afterwards only IT may move it (with a reason).
-- An overdue schedule (window already passed) may be moved to a working day from today on; its window stays as it
-- was, so the PM still counts as late in the reports.
CREATE OR REPLACE FUNCTION pm_reschedule(p_schedule uuid, p_new_at timestamptz, p_requested_by text, p_reason text, p_by uuid)
RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  s pm_schedules%ROWTYPE;
  c pm_campaigns%ROWTYPE;
  v_day date;
  v_today date := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  v_counted boolean;
  v_late boolean;
  v_escalated boolean;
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
  v_late := s.status = 'overdue' OR s.window_end < v_today;
  IF v_late THEN
    IF v_day < v_today THEN
      RAISE EXCEPTION 'Jadwal yang terlambat hanya bisa dipindah ke hari ini atau sesudahnya';
    END IF;
    IF coalesce(trim(p_reason), '') = '' THEN
      RAISE EXCEPTION 'Jadwal ini sudah lewat batas waktu; alasan wajib diisi';
    END IF;
  ELSIF v_day < s.window_start OR v_day > s.window_end THEN
    RAISE EXCEPTION 'Tanggal baru harus di antara % dan %', s.window_start, s.window_end;
  END IF;
  IF extract(isodow FROM v_day) > 5 OR v_day = ANY (c.holidays) THEN
    RAISE EXCEPTION 'Tanggal baru jatuh di akhir pekan atau hari libur';
  END IF;

  v_escalated := EXISTS (SELECT 1 FROM pm_revisions WHERE schedule_id = s.id AND requested_by = 'escalation');
  v_counted := p_requested_by IN ('user', 'no_show');

  IF s.planned_at IS NOT NULL AND p_requested_by IN ('it', 'escalation') AND coalesce(trim(p_reason), '') = '' THEN
    RAISE EXCEPTION 'Alasan wajib diisi untuk penggantian jadwal oleh IT atau eskalasi';
  END IF;
  IF p_requested_by = 'escalation' THEN
    IF s.revision_count < c.max_revisions THEN
      RAISE EXCEPTION 'Eskalasi baru bisa dipakai setelah batas ganti jadwal (% kali) tercapai', c.max_revisions;
    END IF;
    IF v_escalated THEN
      RAISE EXCEPTION 'Jadwal ini sudah ditetapkan lewat eskalasi';
    END IF;
  END IF;
  IF v_counted AND v_escalated THEN
    RAISE EXCEPTION 'Jadwal sudah dikunci lewat eskalasi; hanya tim IT yang bisa memindahkannya';
  END IF;
  IF v_counted AND s.revision_count >= c.max_revisions THEN
    RAISE EXCEPTION 'Batas ganti jadwal (% kali) sudah tercapai. Tetapkan tanggal final lewat eskalasi.', c.max_revisions;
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

-- ---------------------------------------------------------------- asset_assign: flow guards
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
  -- Flow guard: a disposed asset is closed; a lost one may only come back to stock (found again).
  IF a.status = 'disposed' THEN
    RAISE EXCEPTION 'Aset ini sudah dihapuskan. Riwayatnya hanya bisa dikoreksi.';
  END IF;
  IF a.status = 'lost' AND p_pic IS NOT NULL THEN
    RAISE EXCEPTION 'Aset ini tercatat hilang. Catat dulu pengembalian (ditemukan) sebelum diserahterimakan.';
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
