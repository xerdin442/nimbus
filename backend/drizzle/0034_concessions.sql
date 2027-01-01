CREATE TYPE "public"."concession_category" AS ENUM('popcorn', 'drinks', 'snacks', 'combos');--> statement-breakpoint
CREATE TYPE "public"."payment_intent" AS ENUM('ticket', 'concession');--> statement-breakpoint
ALTER TYPE "public"."activity_action" ADD VALUE 'concession.sold' BEFORE 'showtime.cancelled';--> statement-breakpoint
ALTER TYPE "public"."activity_action" ADD VALUE 'concession.refunded' BEFORE 'showtime.cancelled';--> statement-breakpoint
ALTER TYPE "public"."activity_entity" ADD VALUE 'concession_order' BEFORE 'showtime';--> statement-breakpoint
CREATE TABLE "concession_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"livemode" boolean NOT NULL,
	"location_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"category" "concession_category" NOT NULL,
	"price" integer NOT NULL,
	"stock_count" integer,
	"is_sold_out" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "concession_items_stock_count_check" CHECK ("concession_items"."stock_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "concession_order_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"livemode" boolean NOT NULL,
	"order_id" uuid NOT NULL,
	"item_id" uuid,
	"name" text NOT NULL,
	"price" integer NOT NULL,
	"quantity" integer NOT NULL,
	"is_stock_taken" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "concession_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"livemode" boolean NOT NULL,
	"location_id" uuid NOT NULL,
	"reservation_id" uuid,
	"code" text,
	"total" integer NOT NULL,
	"currency" char(3) NOT NULL,
	"created_by_user_id" uuid,
	"collected_at" timestamp with time zone,
	"collected_by_user_id" uuid,
	"refunded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "concession_orders_code_check" CHECK (("concession_orders"."reservation_id" is null) = ("concession_orders"."code" is not null))
);
--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "reservation_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "refunds" ALTER COLUMN "reservation_id" DROP NOT NULL;--> statement-breakpoint
-- Every payment so far was for tickets. New ones always say what they're for.
ALTER TABLE "payments" ADD COLUMN "intent" "payment_intent" DEFAULT 'ticket' NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "intent" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "concession_order_id" uuid;--> statement-breakpoint
ALTER TABLE "concession_items" ADD CONSTRAINT "concession_items_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concession_items" ADD CONSTRAINT "concession_items_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concession_order_items" ADD CONSTRAINT "concession_order_items_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concession_order_items" ADD CONSTRAINT "concession_order_items_order_id_concession_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."concession_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concession_order_items" ADD CONSTRAINT "concession_order_items_item_id_concession_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."concession_items"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concession_orders" ADD CONSTRAINT "concession_orders_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concession_orders" ADD CONSTRAINT "concession_orders_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concession_orders" ADD CONSTRAINT "concession_orders_reservation_id_reservations_id_fk" FOREIGN KEY ("reservation_id") REFERENCES "public"."reservations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concession_orders" ADD CONSTRAINT "concession_orders_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "concession_orders" ADD CONSTRAINT "concession_orders_collected_by_user_id_users_id_fk" FOREIGN KEY ("collected_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "concession_items_location_id_idx" ON "concession_items" USING btree ("location_id");--> statement-breakpoint
CREATE INDEX "concession_order_items_order_id_idx" ON "concession_order_items" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "concession_order_items_item_id_idx" ON "concession_order_items" USING btree ("item_id");--> statement-breakpoint
CREATE UNIQUE INDEX "concession_orders_reservation_id_unique" ON "concession_orders" USING btree ("reservation_id");--> statement-breakpoint
CREATE UNIQUE INDEX "concession_orders_organization_id_code_unique" ON "concession_orders" USING btree ("organization_id","code");--> statement-breakpoint
CREATE INDEX "concession_orders_location_id_created_at_idx" ON "concession_orders" USING btree ("location_id","created_at");--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_concession_order_id_concession_orders_id_fk" FOREIGN KEY ("concession_order_id") REFERENCES "public"."concession_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "payments_concession_order_id_idx" ON "payments" USING btree ("concession_order_id");--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_intent_check" CHECK (case "payments"."intent"
        when 'ticket' then "payments"."reservation_id" is not null and "payments"."concession_order_id" is null
        when 'concession' then "payments"."concession_order_id" is not null and "payments"."reservation_id" is null
      end);--> statement-breakpoint
SELECT enable_tenant_mode_rls('concession_items');--> statement-breakpoint
SELECT enable_tenant_mode_rls('concession_orders');--> statement-breakpoint
SELECT enable_tenant_mode_rls('concession_order_items');
