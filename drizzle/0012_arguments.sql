CREATE TYPE "public"."argument_side" AS ENUM('pro', 'con');--> statement-breakpoint
CREATE TABLE "argument_upvotes" (
	"argument_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "argument_upvotes_argument_id_user_id_pk" PRIMARY KEY("argument_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "arguments" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "arguments_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"proposal_id" integer NOT NULL,
	"subtext_id" integer,
	"author_id" text NOT NULL,
	"side" "argument_side" NOT NULL,
	"claim" text NOT NULL,
	"body" text NOT NULL,
	"sources" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "argument_upvotes" ADD CONSTRAINT "argument_upvotes_argument_id_arguments_id_fk" FOREIGN KEY ("argument_id") REFERENCES "public"."arguments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "argument_upvotes" ADD CONSTRAINT "argument_upvotes_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arguments" ADD CONSTRAINT "arguments_proposal_id_proposals_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."proposals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arguments" ADD CONSTRAINT "arguments_subtext_id_subtexts_id_fk" FOREIGN KEY ("subtext_id") REFERENCES "public"."subtexts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arguments" ADD CONSTRAINT "arguments_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "argument_upvotes_user" ON "argument_upvotes" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "arguments_target" ON "arguments" USING btree ("proposal_id","subtext_id");--> statement-breakpoint
CREATE INDEX "arguments_author" ON "arguments" USING btree ("author_id");