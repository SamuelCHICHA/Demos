CREATE TYPE "public"."appeal_outcome" AS ENUM('upheld', 'reversed');--> statement-breakpoint
CREATE TYPE "public"."moderator_application_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "public"."removal_outcome" AS ENUM('removed', 'kept');--> statement-breakpoint
CREATE TABLE "appeal_panelists" (
	"appeal_id" integer NOT NULL,
	"moderator_id" integer NOT NULL,
	"vote" "appeal_outcome",
	"voted_at" timestamp with time zone,
	CONSTRAINT "appeal_panelists_appeal_id_moderator_id_pk" PRIMARY KEY("appeal_id","moderator_id")
);
--> statement-breakpoint
CREATE TABLE "appeals" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "appeals_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"action_id" integer NOT NULL,
	"contester_id" text NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"outcome" "appeal_outcome",
	"decided_at" timestamp with time zone,
	CONSTRAINT "appeals_actionId_unique" UNIQUE("action_id")
);
--> statement-breakpoint
CREATE TABLE "moderator_applications" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "moderator_applications_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"user_id" text NOT NULL,
	"area_id" integer NOT NULL,
	"motivation" text NOT NULL,
	"rulebook_accepted_at" timestamp with time zone NOT NULL,
	"status" "moderator_application_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "removal_ballots" (
	"vote_id" integer NOT NULL,
	"moderator_id" integer NOT NULL,
	"yes" boolean NOT NULL,
	CONSTRAINT "removal_ballots_vote_id_moderator_id_pk" PRIMARY KEY("vote_id","moderator_id")
);
--> statement-breakpoint
CREATE TABLE "removal_votes" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "removal_votes_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"moderator_id" integer NOT NULL,
	"appeal_id" integer NOT NULL,
	"called_by_id" integer NOT NULL,
	"reason" text NOT NULL,
	"statement" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closes_at" timestamp with time zone NOT NULL,
	"outcome" "removal_outcome",
	"yes_count" integer,
	"no_count" integer
);
--> statement-breakpoint
ALTER TABLE "appeal_panelists" ADD CONSTRAINT "appeal_panelists_appeal_id_appeals_id_fk" FOREIGN KEY ("appeal_id") REFERENCES "public"."appeals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appeal_panelists" ADD CONSTRAINT "appeal_panelists_moderator_id_moderators_id_fk" FOREIGN KEY ("moderator_id") REFERENCES "public"."moderators"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appeals" ADD CONSTRAINT "appeals_action_id_moderation_actions_id_fk" FOREIGN KEY ("action_id") REFERENCES "public"."moderation_actions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appeals" ADD CONSTRAINT "appeals_contester_id_user_id_fk" FOREIGN KEY ("contester_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "moderator_applications" ADD CONSTRAINT "moderator_applications_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "moderator_applications" ADD CONSTRAINT "moderator_applications_area_id_areas_id_fk" FOREIGN KEY ("area_id") REFERENCES "public"."areas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "removal_ballots" ADD CONSTRAINT "removal_ballots_vote_id_removal_votes_id_fk" FOREIGN KEY ("vote_id") REFERENCES "public"."removal_votes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "removal_ballots" ADD CONSTRAINT "removal_ballots_moderator_id_moderators_id_fk" FOREIGN KEY ("moderator_id") REFERENCES "public"."moderators"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "removal_votes" ADD CONSTRAINT "removal_votes_moderator_id_moderators_id_fk" FOREIGN KEY ("moderator_id") REFERENCES "public"."moderators"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "removal_votes" ADD CONSTRAINT "removal_votes_appeal_id_appeals_id_fk" FOREIGN KEY ("appeal_id") REFERENCES "public"."appeals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "removal_votes" ADD CONSTRAINT "removal_votes_called_by_id_moderators_id_fk" FOREIGN KEY ("called_by_id") REFERENCES "public"."moderators"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "appeal_panelists_moderator" ON "appeal_panelists" USING btree ("moderator_id");--> statement-breakpoint
CREATE UNIQUE INDEX "moderator_applications_one_pending" ON "moderator_applications" USING btree ("user_id") WHERE "moderator_applications"."status" = 'pending';--> statement-breakpoint
CREATE UNIQUE INDEX "removal_votes_one_open" ON "removal_votes" USING btree ("moderator_id") WHERE "removal_votes"."outcome" is null;