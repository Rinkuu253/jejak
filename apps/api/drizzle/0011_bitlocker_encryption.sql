CREATE TABLE "bitlocker_key_views" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"viewed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bitlocker_keys" DROP CONSTRAINT "bitlocker_keys_asset_key";--> statement-breakpoint
ALTER TABLE "bitlocker_keys" ADD COLUMN "recovery_key_hash" text;--> statement-breakpoint
ALTER TABLE "bitlocker_key_views" ADD CONSTRAINT "bitlocker_key_views_key_id_bitlocker_keys_id_fk" FOREIGN KEY ("key_id") REFERENCES "public"."bitlocker_keys"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bitlocker_key_views" ADD CONSTRAINT "bitlocker_key_views_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bitlocker_key_views_viewed_at_idx" ON "bitlocker_key_views" USING btree ("viewed_at");--> statement-breakpoint
ALTER TABLE "bitlocker_keys" ADD CONSTRAINT "bitlocker_keys_asset_hash" UNIQUE("asset_id","recovery_key_hash");--> statement-breakpoint
-- NOT VALID: refuses readable keys from here on. The API's bootstrap encrypts the ones already stored, then validates it.
ALTER TABLE "bitlocker_keys" ADD CONSTRAINT "bitlocker_keys_sealed_check" CHECK ("bitlocker_keys"."recovery_key" LIKE 'v1.%' AND "bitlocker_keys"."recovery_key_hash" IS NOT NULL) NOT VALID;
--> statement-breakpoint

-- A view record is visible to whoever may see its key, and so its asset.
ALTER TABLE bitlocker_key_views ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY key_visible ON bitlocker_key_views USING (EXISTS (SELECT 1 FROM bitlocker_keys k WHERE k.id = bitlocker_key_views.key_id))
  WITH CHECK (EXISTS (SELECT 1 FROM bitlocker_keys k WHERE k.id = bitlocker_key_views.key_id));
