ALTER TYPE "public"."platform_action" ADD VALUE 'payment.matched';--> statement-breakpoint
ALTER TYPE "public"."platform_action" ADD VALUE 'payment.retried';--> statement-breakpoint
ALTER TYPE "public"."platform_action" ADD VALUE 'payment.ignored';--> statement-breakpoint
ALTER TABLE "billing_events" ADD COLUMN "customer_code" text;--> statement-breakpoint
ALTER TABLE "billing_events" ADD COLUMN "failed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "billing_events" ADD COLUMN "error" text;--> statement-breakpoint
CREATE INDEX "billing_events_unprocessed_idx" ON "billing_events" USING btree ("created_at") WHERE "billing_events"."processed_at" is null;