CREATE TABLE "proposal_points" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "proposal_points_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"proposal_id" integer NOT NULL,
	"title" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subtext_cosigners" (
	"subtext_id" integer NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subtext_cosigners_subtext_id_user_id_pk" PRIMARY KEY("subtext_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "subtexts" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "subtexts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"proposal_id" integer NOT NULL,
	"point_id" integer NOT NULL,
	"author_id" text NOT NULL,
	"body" text NOT NULL,
	"purpose" text NOT NULL,
	"qualified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "proposal_points" ADD CONSTRAINT "proposal_points_proposal_id_proposals_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."proposals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subtext_cosigners" ADD CONSTRAINT "subtext_cosigners_subtext_id_subtexts_id_fk" FOREIGN KEY ("subtext_id") REFERENCES "public"."subtexts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subtext_cosigners" ADD CONSTRAINT "subtext_cosigners_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subtexts" ADD CONSTRAINT "subtexts_proposal_id_proposals_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."proposals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subtexts" ADD CONSTRAINT "subtexts_point_id_proposal_points_id_fk" FOREIGN KEY ("point_id") REFERENCES "public"."proposal_points"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subtexts" ADD CONSTRAINT "subtexts_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "proposal_points_proposal" ON "proposal_points" USING btree ("proposal_id");--> statement-breakpoint
CREATE INDEX "subtext_cosigners_user" ON "subtext_cosigners" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "subtexts_proposal" ON "subtexts" USING btree ("proposal_id","point_id");--> statement-breakpoint
CREATE INDEX "subtexts_author" ON "subtexts" USING btree ("author_id");