ALTER TABLE "shopping_items" ADD COLUMN "checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "shopping_items" ADD CONSTRAINT "shopping_items_list_position_uq" UNIQUE("list_id","position");--> statement-breakpoint
ALTER TABLE "shopping_items" ADD CONSTRAINT "shopping_items_checked_at_chk" CHECK ("shopping_items"."checked" = ("shopping_items"."checked_at" IS NOT NULL));