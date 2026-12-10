CREATE TYPE "public"."area_level" AS ENUM('world', 'continent', 'country', 'region', 'department', 'commune');--> statement-breakpoint
CREATE TABLE "areas" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "areas_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"level" "area_level" NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"path" "ltree" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "areas_path_unique" UNIQUE("path"),
	CONSTRAINT "areas_level_code_unique" UNIQUE("level","code")
);
--> statement-breakpoint
CREATE INDEX "areas_path_gist" ON "areas" USING gist ("path");