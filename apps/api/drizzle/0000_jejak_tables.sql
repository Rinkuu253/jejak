CREATE EXTENSION IF NOT EXISTS citext;--> statement-breakpoint
CREATE TABLE "asset_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"asset_id" uuid NOT NULL,
	"unit_id" uuid NOT NULL,
	"event_type" text NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"before_state" jsonb,
	"after_state" jsonb,
	"note" text,
	"ticket_no" text,
	"corrects_id" uuid,
	"doc_status" text DEFAULT 'not_required' NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "asset_events_doc_status_check" CHECK ("asset_events"."doc_status" in ('not_required', 'waiting', 'complete'))
);
--> statement-breakpoint
CREATE TABLE "asset_master_import" (
	"asset_number" text,
	"area" text,
	"owning_department" text,
	"asset_group" text,
	"parent_asset_number" text,
	"wip_accounting_class" text,
	"opm_number" text,
	"fa_asset_number" text,
	"asset_description" text,
	"serial_number" text,
	"asset_criticality" text,
	"net_book_value" text,
	"machine_id" text,
	"machine_device_name" text,
	"manufacture" text,
	"room_location" text,
	"machine_device_type" text,
	"machine_device_sn" text,
	"manufacturer_year" text,
	"start_using_year" text,
	"spec_status" text,
	"capacity" text,
	"line_produksi" text,
	"message" text,
	"fa_number" text,
	"unit_code" text
);
--> statement-breakpoint
CREATE TABLE "assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"asset_number" text NOT NULL,
	"area" text,
	"owning_department" text,
	"asset_group" text,
	"parent_asset_number" text,
	"wip_accounting_class" text,
	"opm_number" text,
	"fa_asset_number" text,
	"description" text,
	"serial_number" text,
	"criticality" text,
	"net_book_value" numeric,
	"spec" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"master_synced_at" timestamp with time zone,
	"status" text DEFAULT 'available' NOT NULL,
	"pic_user_id" uuid,
	"location" text,
	"condition" text,
	"accessories" text,
	"device_info" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"bios_serial" text,
	"hostname" text,
	"created_by" uuid,
	"updated_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assets_asset_number_unique" UNIQUE("asset_number"),
	CONSTRAINT "assets_criticality_check" CHECK ("assets"."criticality" in ('Low', 'Medium', 'High')),
	CONSTRAINT "assets_status_check" CHECK ("assets"."status" in ('in_use', 'available', 'repair', 'lost', 'disposed')),
	CONSTRAINT "assets_condition_check" CHECK ("assets"."condition" in ('good', 'minor_damage', 'major_damage', 'new'))
);
--> statement-breakpoint
CREATE TABLE "attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"asset_id" uuid,
	"event_id" uuid,
	"document_id" uuid,
	"pm_schedule_id" uuid,
	"kind" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"replaced_by" uuid,
	"file_name" text NOT NULL,
	"storage_key" text NOT NULL,
	"mime_type" text,
	"size_bytes" bigint,
	"page_count" integer,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attachments_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "attachments_kind_check" CHECK ("attachments"."kind" in ('photo', 'signed_scan', 'generated_pdf', 'signature', 'pm_photo_before', 'pm_photo_after', 'other'))
);
--> statement-breakpoint
CREATE TABLE "audit_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"audit_id" uuid NOT NULL,
	"unit_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"result" text DEFAULT 'pending' NOT NULL,
	"scanned_at" timestamp with time zone,
	"scanned_by" uuid,
	"note" text,
	CONSTRAINT "audit_items_audit_asset" UNIQUE("audit_id","asset_id"),
	CONSTRAINT "audit_items_result_check" CHECK ("audit_items"."result" in ('pending', 'found', 'wrong_location', 'missing'))
);
--> statement-breakpoint
CREATE TABLE "audits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"title" text NOT NULL,
	"location" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"created_by" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "device_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"asset_id" uuid,
	"schedule_id" uuid,
	"asset_number" text,
	"hostname" text,
	"bios_serial" text,
	"matched_by" text,
	"payload" jsonb NOT NULL,
	"uploaded_by" uuid NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "device_reports_matched_by_check" CHECK ("device_reports"."matched_by" in ('asset_number', 'bios_serial', 'hostname', 'manual'))
);
--> statement-breakpoint
CREATE TABLE "document_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_type" text NOT NULL,
	"doc_type_id" uuid NOT NULL,
	"required" boolean DEFAULT true NOT NULL,
	CONSTRAINT "document_rules_event_type_unique" UNIQUE("event_type")
);
--> statement-breakpoint
CREATE TABLE "document_sequences" (
	"unit_id" uuid NOT NULL,
	"prefix" text NOT NULL,
	"year" integer NOT NULL,
	"month" integer NOT NULL,
	"last_no" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "document_sequences_unit_id_prefix_year_month_pk" PRIMARY KEY("unit_id","prefix","year","month")
);
--> statement-breakpoint
CREATE TABLE "document_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"number_prefix" text NOT NULL,
	"needs_signature" boolean DEFAULT true NOT NULL,
	CONSTRAINT "document_types_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"doc_type_id" uuid NOT NULL,
	"doc_number" text NOT NULL,
	"event_id" uuid,
	"pm_schedule_id" uuid,
	"status" text DEFAULT 'waiting_signature' NOT NULL,
	"generated_key" text,
	"is_legacy" boolean DEFAULT false NOT NULL,
	"doc_date" date DEFAULT current_date NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "documents_doc_number_unique" UNIQUE("doc_number"),
	CONSTRAINT "documents_status_check" CHECK ("documents"."status" in ('waiting_signature', 'complete', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "kb_articles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"slug" "citext" NOT NULL,
	"title" text NOT NULL,
	"checklist_item_id" uuid,
	"asset_groups" text[] DEFAULT '{}'::text[] NOT NULL,
	"os" text[] DEFAULT '{}'::text[] NOT NULL,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"current_version_id" uuid,
	"ai_usable" boolean DEFAULT true NOT NULL,
	"owner_id" uuid,
	"review_every_months" integer DEFAULT 12 NOT NULL,
	"reviewed_at" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "kb_articles_slug_unique" UNIQUE("slug"),
	CONSTRAINT "kb_articles_kind_check" CHECK ("kb_articles"."kind" in ('checklist_guide', 'troubleshooting', 'sop', 'how_to', 'reference')),
	CONSTRAINT "kb_articles_status_check" CHECK ("kb_articles"."status" in ('draft', 'published', 'archived'))
);
--> statement-breakpoint
CREATE TABLE "kb_chunks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_type" text NOT NULL,
	"source_id" uuid NOT NULL,
	"chunk_no" integer NOT NULL,
	"content" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"content_hash" text NOT NULL,
	"model" text,
	"embedded_at" timestamp with time zone,
	CONSTRAINT "kb_chunks_source_chunk" UNIQUE("source_type","source_id","chunk_no"),
	CONSTRAINT "kb_chunks_source_type_check" CHECK ("kb_chunks"."source_type" in ('kb_version', 'finding'))
);
--> statement-breakpoint
CREATE TABLE "kb_feedback" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"article_id" uuid NOT NULL,
	"version_id" uuid NOT NULL,
	"schedule_id" uuid,
	"user_id" uuid NOT NULL,
	"helpful" boolean NOT NULL,
	"comment" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kb_links" (
	"from_article" uuid NOT NULL,
	"to_article" uuid NOT NULL,
	"relation" text NOT NULL,
	CONSTRAINT "kb_links_from_article_to_article_relation_pk" PRIMARY KEY("from_article","to_article","relation"),
	CONSTRAINT "kb_links_relation_check" CHECK ("kb_links"."relation" in ('see_also', 'fixes', 'prerequisite'))
);
--> statement-breakpoint
CREATE TABLE "kb_media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"storage_key" text NOT NULL,
	"alt_text" text NOT NULL,
	"caption" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "kb_media_storage_key_unique" UNIQUE("storage_key"),
	CONSTRAINT "kb_media_kind_check" CHECK ("kb_media"."kind" in ('image', 'video', 'pdf'))
);
--> statement-breakpoint
CREATE TABLE "kb_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"article_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"summary" text NOT NULL,
	"steps" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"pass_criteria" text,
	"fail_criteria" text,
	"fail_action" text,
	"default_follow_up" text,
	"est_minutes" integer,
	"body_md" text,
	"language" text DEFAULT 'id' NOT NULL,
	"change_note" text NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "kb_versions_article_version" UNIQUE("article_id","version"),
	CONSTRAINT "kb_versions_default_follow_up_check" CHECK ("kb_versions"."default_follow_up" in ('replace_part', 'handled', 'monitor'))
);
--> statement-breakpoint
CREATE TABLE "menus" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"group_label" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"actions" text[] NOT NULL,
	CONSTRAINT "menus_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "pm_campaigns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"name" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"window_days" integer DEFAULT 7 NOT NULL,
	"max_revisions" integer DEFAULT 2 NOT NULL,
	"interval_months" integer DEFAULT 12 NOT NULL,
	"holidays" date[] DEFAULT '{}'::date[] NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pm_checklist_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"template_id" uuid NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"item_group" text NOT NULL,
	"label" text NOT NULL,
	"check_type" text DEFAULT 'manual' NOT NULL,
	"auto_key" integer,
	"is_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "pm_checklist_items_check_type_check" CHECK ("pm_checklist_items"."check_type" in ('auto', 'manual'))
);
--> statement-breakpoint
CREATE TABLE "pm_checklist_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"asset_group" text,
	"is_active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "pm_checklist_templates_asset_group_unique" UNIQUE("asset_group")
);
--> statement-breakpoint
CREATE TABLE "pm_findings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"schedule_id" uuid NOT NULL,
	"item_id" uuid,
	"description" text NOT NULL,
	"action_taken" text,
	"part_replaced" text,
	"ticket_no" text,
	"repair_event_id" uuid,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"guide_version_id" uuid,
	"observed_value" text,
	"root_cause" text,
	"follow_up" text,
	"outcome" text,
	"resolved_at" timestamp with time zone,
	CONSTRAINT "pm_findings_follow_up_check" CHECK ("pm_findings"."follow_up" in ('replace_part', 'handled', 'monitor'))
);
--> statement-breakpoint
CREATE TABLE "pm_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"schedule_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"result" text NOT NULL,
	"source" text DEFAULT 'manual' NOT NULL,
	"value" text,
	"note" text,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"guide_version_id" uuid,
	CONSTRAINT "pm_results_schedule_item" UNIQUE("schedule_id","item_id"),
	CONSTRAINT "pm_results_result_check" CHECK ("pm_results"."result" in ('ok', 'ng', 'na', 'check')),
	CONSTRAINT "pm_results_source_check" CHECK ("pm_results"."source" in ('auto', 'manual'))
);
--> statement-breakpoint
CREATE TABLE "pm_revisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"schedule_id" uuid NOT NULL,
	"old_at" timestamp with time zone,
	"new_at" timestamp with time zone NOT NULL,
	"requested_by" text NOT NULL,
	"counted" boolean NOT NULL,
	"reason" text,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pm_revisions_requested_by_check" CHECK ("pm_revisions"."requested_by" in ('user', 'it', 'no_show'))
);
--> statement-breakpoint
CREATE TABLE "pm_schedules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"campaign_id" uuid NOT NULL,
	"asset_id" uuid NOT NULL,
	"template_id" uuid NOT NULL,
	"technician_id" uuid,
	"due_date" date NOT NULL,
	"window_start" date NOT NULL,
	"window_end" date NOT NULL,
	"planned_at" timestamp with time zone,
	"est_minutes" integer DEFAULT 60 NOT NULL,
	"agreed_with" text,
	"agreed_via" text,
	"agreed_at" timestamp with time zone,
	"revision_count" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'planned' NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"overall_condition" text,
	"signed_by_name" text,
	"signed_at" timestamp with time zone,
	"next_due_date" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pm_schedules_campaign_asset" UNIQUE("campaign_id","asset_id"),
	CONSTRAINT "pm_schedules_agreed_via_check" CHECK ("pm_schedules"."agreed_via" in ('whatsapp', 'phone', 'email', 'in_person', 'other')),
	CONSTRAINT "pm_schedules_status_check" CHECK ("pm_schedules"."status" in ('planned', 'agreed', 'in_progress', 'done', 'overdue', 'cancelled')),
	CONSTRAINT "pm_schedules_overall_condition_check" CHECK ("pm_schedules"."overall_condition" in ('good', 'fair', 'poor'))
);
--> statement-breakpoint
CREATE TABLE "role_permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role_id" uuid NOT NULL,
	"menu_id" uuid NOT NULL,
	"can_view" boolean DEFAULT false NOT NULL,
	"can_create" boolean DEFAULT false NOT NULL,
	"can_update" boolean DEFAULT false NOT NULL,
	"can_delete" boolean DEFAULT false NOT NULL,
	"can_export" boolean DEFAULT false NOT NULL,
	CONSTRAINT "role_permissions_role_menu" UNIQUE("role_id","menu_id")
);
--> statement-breakpoint
CREATE TABLE "roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"all_units" boolean DEFAULT false NOT NULL,
	"is_system" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "roles_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "units" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"code" text NOT NULL,
	"note" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "units_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"unit_id" uuid NOT NULL,
	"role_id" uuid NOT NULL,
	"full_name" text NOT NULL,
	"username" "citext" NOT NULL,
	"email" "citext",
	"department" text,
	"password_hash" text NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"failed_logins" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_username_unique" UNIQUE("username"),
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "asset_events" ADD CONSTRAINT "asset_events_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_events" ADD CONSTRAINT "asset_events_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_events" ADD CONSTRAINT "asset_events_corrects_id_asset_events_id_fk" FOREIGN KEY ("corrects_id") REFERENCES "public"."asset_events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "asset_events" ADD CONSTRAINT "asset_events_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_pic_user_id_users_id_fk" FOREIGN KEY ("pic_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_parent_fk" FOREIGN KEY ("parent_asset_number") REFERENCES "public"."assets"("asset_number") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_event_id_asset_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."asset_events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_pm_schedule_id_pm_schedules_id_fk" FOREIGN KEY ("pm_schedule_id") REFERENCES "public"."pm_schedules"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_replaced_by_attachments_id_fk" FOREIGN KEY ("replaced_by") REFERENCES "public"."attachments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_items" ADD CONSTRAINT "audit_items_audit_id_audits_id_fk" FOREIGN KEY ("audit_id") REFERENCES "public"."audits"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_items" ADD CONSTRAINT "audit_items_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_items" ADD CONSTRAINT "audit_items_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_items" ADD CONSTRAINT "audit_items_scanned_by_users_id_fk" FOREIGN KEY ("scanned_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audits" ADD CONSTRAINT "audits_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audits" ADD CONSTRAINT "audits_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_reports" ADD CONSTRAINT "device_reports_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_reports" ADD CONSTRAINT "device_reports_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_reports" ADD CONSTRAINT "device_reports_schedule_id_pm_schedules_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."pm_schedules"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_reports" ADD CONSTRAINT "device_reports_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_rules" ADD CONSTRAINT "document_rules_doc_type_id_document_types_id_fk" FOREIGN KEY ("doc_type_id") REFERENCES "public"."document_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_sequences" ADD CONSTRAINT "document_sequences_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_doc_type_id_document_types_id_fk" FOREIGN KEY ("doc_type_id") REFERENCES "public"."document_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_event_id_asset_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."asset_events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_pm_schedule_id_pm_schedules_id_fk" FOREIGN KEY ("pm_schedule_id") REFERENCES "public"."pm_schedules"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kb_articles" ADD CONSTRAINT "kb_articles_checklist_item_id_pm_checklist_items_id_fk" FOREIGN KEY ("checklist_item_id") REFERENCES "public"."pm_checklist_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kb_articles" ADD CONSTRAINT "kb_articles_current_version_id_kb_versions_id_fk" FOREIGN KEY ("current_version_id") REFERENCES "public"."kb_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kb_articles" ADD CONSTRAINT "kb_articles_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kb_feedback" ADD CONSTRAINT "kb_feedback_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kb_feedback" ADD CONSTRAINT "kb_feedback_article_id_kb_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."kb_articles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kb_feedback" ADD CONSTRAINT "kb_feedback_version_id_kb_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."kb_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kb_feedback" ADD CONSTRAINT "kb_feedback_schedule_id_pm_schedules_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."pm_schedules"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kb_feedback" ADD CONSTRAINT "kb_feedback_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kb_links" ADD CONSTRAINT "kb_links_from_article_kb_articles_id_fk" FOREIGN KEY ("from_article") REFERENCES "public"."kb_articles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kb_links" ADD CONSTRAINT "kb_links_to_article_kb_articles_id_fk" FOREIGN KEY ("to_article") REFERENCES "public"."kb_articles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kb_media" ADD CONSTRAINT "kb_media_version_id_kb_versions_id_fk" FOREIGN KEY ("version_id") REFERENCES "public"."kb_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kb_versions" ADD CONSTRAINT "kb_versions_article_id_kb_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."kb_articles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kb_versions" ADD CONSTRAINT "kb_versions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pm_campaigns" ADD CONSTRAINT "pm_campaigns_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pm_campaigns" ADD CONSTRAINT "pm_campaigns_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pm_checklist_items" ADD CONSTRAINT "pm_checklist_items_template_id_pm_checklist_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."pm_checklist_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pm_findings" ADD CONSTRAINT "pm_findings_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pm_findings" ADD CONSTRAINT "pm_findings_schedule_id_pm_schedules_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."pm_schedules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pm_findings" ADD CONSTRAINT "pm_findings_item_id_pm_checklist_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."pm_checklist_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pm_findings" ADD CONSTRAINT "pm_findings_repair_event_id_asset_events_id_fk" FOREIGN KEY ("repair_event_id") REFERENCES "public"."asset_events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pm_findings" ADD CONSTRAINT "pm_findings_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pm_findings" ADD CONSTRAINT "pm_findings_guide_version_id_kb_versions_id_fk" FOREIGN KEY ("guide_version_id") REFERENCES "public"."kb_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pm_results" ADD CONSTRAINT "pm_results_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pm_results" ADD CONSTRAINT "pm_results_schedule_id_pm_schedules_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."pm_schedules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pm_results" ADD CONSTRAINT "pm_results_item_id_pm_checklist_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."pm_checklist_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pm_results" ADD CONSTRAINT "pm_results_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pm_results" ADD CONSTRAINT "pm_results_guide_version_id_kb_versions_id_fk" FOREIGN KEY ("guide_version_id") REFERENCES "public"."kb_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pm_revisions" ADD CONSTRAINT "pm_revisions_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pm_revisions" ADD CONSTRAINT "pm_revisions_schedule_id_pm_schedules_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."pm_schedules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pm_revisions" ADD CONSTRAINT "pm_revisions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pm_schedules" ADD CONSTRAINT "pm_schedules_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pm_schedules" ADD CONSTRAINT "pm_schedules_campaign_id_pm_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."pm_campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pm_schedules" ADD CONSTRAINT "pm_schedules_asset_id_assets_id_fk" FOREIGN KEY ("asset_id") REFERENCES "public"."assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pm_schedules" ADD CONSTRAINT "pm_schedules_template_id_pm_checklist_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."pm_checklist_templates"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pm_schedules" ADD CONSTRAINT "pm_schedules_technician_id_users_id_fk" FOREIGN KEY ("technician_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_menu_id_menus_id_fk" FOREIGN KEY ("menu_id") REFERENCES "public"."menus"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_role_id_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "asset_events_asset_idx" ON "asset_events" USING btree ("asset_id","occurred_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "asset_events_unit_idx" ON "asset_events" USING btree ("unit_id","occurred_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "assets_unit_status_idx" ON "assets" USING btree ("unit_id","status");--> statement-breakpoint
CREATE INDEX "assets_pic_idx" ON "assets" USING btree ("pic_user_id");--> statement-breakpoint
CREATE INDEX "assets_serial_idx" ON "assets" USING btree ("serial_number");--> statement-breakpoint
CREATE INDEX "attachments_asset_idx" ON "attachments" USING btree ("asset_id");--> statement-breakpoint
CREATE INDEX "attachments_document_idx" ON "attachments" USING btree ("document_id");--> statement-breakpoint
CREATE INDEX "attachments_event_idx" ON "attachments" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "audit_items_asset_idx" ON "audit_items" USING btree ("asset_id");--> statement-breakpoint
CREATE INDEX "documents_unit_status_idx" ON "documents" USING btree ("unit_id","status");--> statement-breakpoint
CREATE INDEX "documents_event_idx" ON "documents" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "pm_schedules_unit_due_idx" ON "pm_schedules" USING btree ("unit_id","due_date");--> statement-breakpoint
CREATE INDEX "pm_schedules_asset_idx" ON "pm_schedules" USING btree ("asset_id");--> statement-breakpoint
CREATE INDEX "users_unit_idx" ON "users" USING btree ("unit_id");