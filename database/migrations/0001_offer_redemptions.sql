CREATE TABLE "rate_limit" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"count" integer NOT NULL,
	"last_request" bigint NOT NULL,
	CONSTRAINT "rate_limit_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "offer_redemptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"offer_id" uuid NOT NULL,
	"customer_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"discount_amount" numeric(12, 2) NOT NULL,
	"redeemed_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "order_bundles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bundle_number" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"customer_id" uuid NOT NULL,
	"delivery_address_id" uuid,
	"delivery_address_snapshot" jsonb NOT NULL,
	"delivery_latitude" double precision NOT NULL,
	"delivery_longitude" double precision NOT NULL,
	"subtotal" numeric(12, 2) NOT NULL,
	"delivery_fee" numeric(12, 2) NOT NULL,
	"tax_amount" numeric(12, 2) NOT NULL,
	"discount_amount" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"total_amount" numeric(12, 2) NOT NULL,
	"currency" text DEFAULT 'INR' NOT NULL,
	"payment_method" text DEFAULT 'online' NOT NULL,
	"payment_status" text DEFAULT 'pending' NOT NULL,
	"status" text DEFAULT 'created' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "order_bundles_bundle_number_unique" UNIQUE("bundle_number"),
	CONSTRAINT "order_bundles_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "delivery_stops" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"delivery_job_id" uuid NOT NULL,
	"order_id" uuid,
	"store_id" uuid,
	"stop_type" text NOT NULL,
	"sequence" integer NOT NULL,
	"address_label" text NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"arrived_at" timestamp,
	"completed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "delivery_jobs" ALTER COLUMN "order_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "offers" ADD COLUMN "max_redemptions" integer;--> statement-breakpoint
ALTER TABLE "offers" ADD COLUMN "max_redemptions_per_customer" integer;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "bundle_id" uuid;--> statement-breakpoint
ALTER TABLE "delivery_jobs" ADD COLUMN "bundle_id" uuid;--> statement-breakpoint
ALTER TABLE "delivery_jobs" ADD COLUMN "ride_handoff_eligible" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "delivery_jobs" ADD COLUMN "ride_handoff_expires_at" timestamp;--> statement-breakpoint
ALTER TABLE "ride_requests" ADD COLUMN "source_delivery_job_id" uuid;--> statement-breakpoint
ALTER TABLE "ride_requests" ADD COLUMN "preferred_partner_id" uuid;--> statement-breakpoint
ALTER TABLE "ride_requests" ADD COLUMN "handoff_expires_at" timestamp;--> statement-breakpoint
ALTER TABLE "offer_redemptions" ADD CONSTRAINT "offer_redemptions_offer_id_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."offers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offer_redemptions" ADD CONSTRAINT "offer_redemptions_customer_id_customer_profiles_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customer_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "offer_redemptions" ADD CONSTRAINT "offer_redemptions_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_bundles" ADD CONSTRAINT "order_bundles_customer_id_customer_profiles_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customer_profiles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_bundles" ADD CONSTRAINT "order_bundles_delivery_address_id_customer_addresses_id_fk" FOREIGN KEY ("delivery_address_id") REFERENCES "public"."customer_addresses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_stops" ADD CONSTRAINT "delivery_stops_delivery_job_id_delivery_jobs_id_fk" FOREIGN KEY ("delivery_job_id") REFERENCES "public"."delivery_jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_stops" ADD CONSTRAINT "delivery_stops_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_stops" ADD CONSTRAINT "delivery_stops_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "offer_redemptions_offer_idx" ON "offer_redemptions" USING btree ("offer_id");--> statement-breakpoint
CREATE INDEX "offer_redemptions_customer_idx" ON "offer_redemptions" USING btree ("offer_id","customer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "offer_redemptions_offer_order_uidx" ON "offer_redemptions" USING btree ("offer_id","order_id");--> statement-breakpoint
CREATE INDEX "order_bundles_customer_idx" ON "order_bundles" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "delivery_stops_job_seq_idx" ON "delivery_stops" USING btree ("delivery_job_id","sequence");--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_bundle_id_order_bundles_id_fk" FOREIGN KEY ("bundle_id") REFERENCES "public"."order_bundles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_jobs" ADD CONSTRAINT "delivery_jobs_bundle_id_order_bundles_id_fk" FOREIGN KEY ("bundle_id") REFERENCES "public"."order_bundles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ride_requests" ADD CONSTRAINT "ride_requests_source_delivery_job_id_delivery_jobs_id_fk" FOREIGN KEY ("source_delivery_job_id") REFERENCES "public"."delivery_jobs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ride_requests" ADD CONSTRAINT "ride_requests_preferred_partner_id_mobility_partner_profiles_id_fk" FOREIGN KEY ("preferred_partner_id") REFERENCES "public"."mobility_partner_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "orders_bundle_idx" ON "orders" USING btree ("bundle_id");--> statement-breakpoint
ALTER TABLE "delivery_jobs" ADD CONSTRAINT "delivery_jobs_bundle_id_unique" UNIQUE("bundle_id");