ALTER TYPE "public"."platform_action" ADD VALUE 'plan.added';--> statement-breakpoint
ALTER TYPE "public"."platform_action" ADD VALUE 'plan.code_changed';--> statement-breakpoint
ALTER TYPE "public"."platform_action" ADD VALUE 'plan.discount_changed';--> statement-breakpoint
ALTER TYPE "public"."platform_action" ADD VALUE 'plan.limits_changed';--> statement-breakpoint
ALTER TYPE "public"."platform_action" ADD VALUE 'plan.shown';--> statement-breakpoint
ALTER TYPE "public"."platform_action" ADD VALUE 'plan.hidden';--> statement-breakpoint
ALTER TYPE "public"."platform_action" ADD VALUE 'plan.retired';--> statement-breakpoint
ALTER TYPE "public"."platform_action" ADD VALUE 'plan.restored';--> statement-breakpoint
ALTER TABLE "platform_logs" ADD COLUMN "details" jsonb;--> statement-breakpoint
CREATE UNIQUE INDEX "plans_one_on_sale" ON "plans" USING btree ("tier","interval") WHERE "plans"."is_public" AND "plans"."is_active";