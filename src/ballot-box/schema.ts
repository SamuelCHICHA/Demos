import {
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
} from "drizzle-orm/pg-core";

/**
 * The ballot box's own database, apart from the main one. It never holds a
 * user id, a name or a time: only pseudonyms and choices.
 */

export const choice = pgEnum("choice", ["for", "against", "abstain"]);

/**
 * Who put the ballot in the box: the voter, or their delegate on their
 * behalf (after the pilot). A ballot cast by the voter is never replaced
 * by their delegate's.
 */
export const castBy = pgEnum("cast_by", ["self", "delegate"]);

/**
 * One ballot per voter and question. `voterKey` is a keyed hash of the
 * user id and the question, made with BALLOT_KEY, which only the ballot box
 * knows: it changes from one question to the next, and can't be turned back
 * into a user id.
 */
export const ballots = pgTable(
  "ballots",
  {
    /** What is voted on, like "proposal:20". */
    question: text().notNull(),
    voterKey: text().notNull(),
    choice: choice().notNull(),
    /** A hash of the voter's verification code, published with results. */
    receiptHash: text().notNull(),
    castBy: castBy().notNull().default("self"),
    /**
     * The area just below the question's area where the voter lives, for
     * the breakdown of results (a région for a national vote). Erased once
     * the results are frozen.
     */
    subArea: integer(),
  },
  (table) => [primaryKey({ columns: [table.question, table.voterKey] })],
);
