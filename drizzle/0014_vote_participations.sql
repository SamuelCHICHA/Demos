CREATE TABLE "vote_participations" (
	"user_id" text NOT NULL,
	"question" text NOT NULL,
	"voted_on" date NOT NULL,
	CONSTRAINT "vote_participations_user_id_question_pk" PRIMARY KEY("user_id","question")
);
--> statement-breakpoint
ALTER TABLE "vote_participations" ADD CONSTRAINT "vote_participations_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "vote_participations_question" ON "vote_participations" USING btree ("question");