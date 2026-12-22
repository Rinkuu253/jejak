ALTER TABLE "assets" ADD COLUMN "pic_name" text;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_pic_check" CHECK ("assets"."pic_user_id" is null or "assets"."pic_name" is null);
--> statement-breakpoint

-- ---------------------------------------------------------------- asset_assign: the holder may be a typed name
-- p_pic_name is used when p_pic is null: a handover to someone without an account. The asset then stays in its unit
-- unless p_unit says otherwise. Dropped first because an extra parameter would otherwise add a second overload.
DROP FUNCTION asset_assign(uuid, uuid, uuid, text, uuid, jsonb, timestamptz, text, text);
--> statement-breakpoint
CREATE FUNCTION asset_assign(
  p_asset uuid,
  p_pic uuid,
  p_by uuid,
  p_note text DEFAULT NULL,
  p_unit uuid DEFAULT NULL,
  p_changes jsonb DEFAULT '{}'::jsonb,
  p_occurred_at timestamptz DEFAULT now(),
  p_ticket text DEFAULT NULL,
  p_doc_status text DEFAULT 'not_required',
  p_pic_name text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql AS $$
DECLARE
  a assets%ROWTYPE;
  v_pic_unit uuid;
  v_typed text := CASE WHEN p_pic IS NULL THEN nullif(trim(p_pic_name), '') END;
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
  IF a.status = 'lost' AND (p_pic IS NOT NULL OR v_typed IS NOT NULL) THEN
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
  ELSIF v_typed IS NOT NULL THEN
    v_pic_name := v_typed;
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
  SELECT full_name INTO v_old_pic_name FROM users WHERE id = a.pic_user_id;
  v_old_pic_name := coalesce(v_old_pic_name, a.pic_name);

  IF a.status IS DISTINCT FROM v_status THEN
    b := b || jsonb_build_object('status', a.status);   af := af || jsonb_build_object('status', v_status);
  END IF;
  -- A handover always names its holder, also when it goes back to the same person: the document reads it from here.
  IF v_type = 'handover' OR a.pic_user_id IS NOT NULL OR a.pic_name IS NOT NULL THEN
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
  SET status = v_status, pic_user_id = p_pic, pic_name = v_typed, unit_id = v_unit, location = v_loc, condition = v_cond,
      accessories = v_acc, updated_by = p_by, updated_at = now()
  WHERE id = a.id;

  RETURN v_event;
END $$;
