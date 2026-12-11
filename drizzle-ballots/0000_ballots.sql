CREATE TYPE "public"."choice" AS ENUM('for', 'against', 'abstain');--> statement-breakpoint
CREATE TABLE "ballots" (
	"question" text NOT NULL,
	"voter_key" text NOT NULL,
	"choice" "choice" NOT NULL,
	"receipt_hash" text NOT NULL,
	CONSTRAINT "ballots_question_voter_key_pk" PRIMARY KEY("question","voter_key")
);
