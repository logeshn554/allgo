ALTER TABLE "delivery_jobs" ADD COLUMN "customer_id" uuid;--> statement-breakpoint
ALTER TABLE "delivery_jobs" ADD COLUMN "fee_amount" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "delivery_jobs" ADD COLUMN "payment_method" text;--> statement-breakpoint
ALTER TABLE "delivery_jobs" ADD COLUMN "payment_status" text;--> statement-breakpoint
ALTER TABLE "delivery_jobs" ADD COLUMN "recipient_name" text;--> statement-breakpoint
ALTER TABLE "delivery_jobs" ADD COLUMN "recipient_phone" text;--> statement-breakpoint
ALTER TABLE "delivery_jobs" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "delivery_jobs" ADD CONSTRAINT "delivery_jobs_customer_id_customer_profiles_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customer_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "delivery_jobs_customer_idx" ON "delivery_jobs" USING btree ("customer_id");--> statement-breakpoint
ALTER TABLE "delivery_jobs" ADD CONSTRAINT "delivery_jobs_idempotency_key_unique" UNIQUE("idempotency_key");