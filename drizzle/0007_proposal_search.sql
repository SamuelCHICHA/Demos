DROP INDEX "proposals_area";--> statement-breakpoint
ALTER TABLE "proposals" ADD COLUMN "search_text" text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE INDEX "proposals_area" ON "proposals" USING btree ("area_id","status","ends_at");