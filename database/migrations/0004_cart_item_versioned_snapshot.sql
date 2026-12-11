ALTER TABLE "cart_items" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "source_cart_item_id" uuid;--> statement-breakpoint
ALTER TABLE "order_items" ADD COLUMN "source_cart_item_version" integer;