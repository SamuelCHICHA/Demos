CREATE TYPE "public"."vote_outcome" AS ENUM('adopted', 'rejected', 'beaten');--> statement-breakpoint
CREATE TABLE "vote_results" (
	"question" text PRIMARY KEY NOT NULL,
	"proposal_id" integer NOT NULL,
	"frozen_at" timestamp with time zone NOT NULL,
	"eligible" integer NOT NULL,
	"for_count" integer NOT NULL,
	"against_count" integer NOT NULL,
	"abstain_count" integer NOT NULL,
	"outcome" "vote_outcome" NOT NULL,
	"set_hash" text NOT NULL,
	"receipt_hashes" jsonb NOT NULL,
	"breakdown" jsonb
);
--> statement-breakpoint
ALTER TABLE "vote_results" ADD CONSTRAINT "vote_results_proposal_id_proposals_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."proposals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "vote_results_proposal" ON "vote_results" USING btree ("proposal_id");