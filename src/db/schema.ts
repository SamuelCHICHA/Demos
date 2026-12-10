import {
  integer,
  pgTable,
  smallint,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

/**
 * The community rules that every moderation decision must cite.
 * The text is shown to users, so it is in French.
 */
export const rulebookRules = pgTable("rulebook_rules", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  /** Position in the rulebook, starting at 1. */
  number: smallint().notNull().unique(),
  title: text().notNull(),
  description: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});
