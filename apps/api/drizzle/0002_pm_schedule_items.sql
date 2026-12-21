CREATE TABLE "pm_schedule_items" (
	"unit_id" uuid NOT NULL,
	"schedule_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"sort_order" integer NOT NULL,
	"item_group" text NOT NULL,
	"label" text NOT NULL,
	"check_type" text NOT NULL,
	"auto_key" integer,
	CONSTRAINT "pm_schedule_items_schedule_id_item_id_pk" PRIMARY KEY("schedule_id","item_id"),
	CONSTRAINT "pm_schedule_items_check_type_check" CHECK ("pm_schedule_items"."check_type" in ('auto', 'manual'))
);
--> statement-breakpoint
ALTER TABLE "pm_revisions" DROP CONSTRAINT "pm_revisions_requested_by_check";--> statement-breakpoint
ALTER TABLE "pm_schedule_items" ADD CONSTRAINT "pm_schedule_items_unit_id_units_id_fk" FOREIGN KEY ("unit_id") REFERENCES "public"."units"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pm_schedule_items" ADD CONSTRAINT "pm_schedule_items_schedule_id_pm_schedules_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."pm_schedules"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pm_schedule_items" ADD CONSTRAINT "pm_schedule_items_item_id_pm_checklist_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."pm_checklist_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pm_schedule_items_item_idx" ON "pm_schedule_items" USING btree ("item_id");--> statement-breakpoint
ALTER TABLE "pm_revisions" ADD CONSTRAINT "pm_revisions_requested_by_check" CHECK ("pm_revisions"."requested_by" in ('user', 'it', 'no_show', 'escalation'));