CREATE TYPE "public"."cast_by" AS ENUM('self', 'delegate');--> statement-breakpoint
ALTER TABLE "ballots" ADD COLUMN "cast_by" "cast_by" DEFAULT 'self' NOT NULL;