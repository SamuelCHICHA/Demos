CREATE TYPE "public"."proposal_category" AS ENUM('environment', 'mobility', 'housing', 'health', 'education', 'culture', 'economy', 'solidarity', 'safety', 'democracy', 'publicServices', 'other');--> statement-breakpoint
CREATE TYPE "public"."proposal_status" AS ENUM('draft', 'framing', 'building', 'voting', 'result');--> statement-breakpoint
CREATE TABLE "proposals" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "proposals_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"author_id" text NOT NULL,
	"area_id" integer NOT NULL,
	"category" "proposal_category" NOT NULL,
	"status" "proposal_status" DEFAULT 'draft' NOT NULL,
	"title" text NOT NULL,
	"purpose" text NOT NULL,
	"body" text NOT NULL,
	"duration_days" smallint NOT NULL,
	"published_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "proposals_duration_days" CHECK ("proposals"."duration_days" between 7 and 90)
);
--> statement-breakpoint
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_area_id_areas_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."areas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "proposals_author" ON "proposals" USING btree ("author_id","status");--> statement-breakpoint
CREATE INDEX "proposals_area" ON "proposals" USING btree ("area_id","status");