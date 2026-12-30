DROP INDEX "plans_one_on_sale";--> statement-breakpoint
ALTER TABLE "plans" ADD COLUMN "organization_id" uuid;--> statement-breakpoint
ALTER TABLE "plans" ADD CONSTRAINT "plans_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "plans_one_on_sale_per_cinema" ON "plans" USING btree ("organization_id","interval") WHERE "plans"."is_public" AND "plans"."is_active" AND "plans"."organization_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "plans_one_on_sale" ON "plans" USING btree ("tier","interval") WHERE "plans"."is_public" AND "plans"."is_active" AND "plans"."organization_id" IS NULL;--> statement-breakpoint
ALTER TABLE "plans" ADD CONSTRAINT "plans_enterprise_cinema_check" CHECK (("plans"."tier" = 'enterprise') = ("plans"."organization_id" IS NOT NULL));