ALTER TABLE "subscriptions" ADD COLUMN "pending_subscription_code" text;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD COLUMN "pending_email_token" text;