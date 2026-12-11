import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "./schema";

const url = process.env.BALLOT_DATABASE_URL;
if (!url) {
  throw new Error(
    "BALLOT_DATABASE_URL is not set. Copy it from .env.example, then run `pnpm db:migrate`.",
  );
}

/** The ballot box's own connection: it never reads the main database. */
export const ballotClient = postgres(url, { max: 5 });
export const ballotDb = drizzle({
  client: ballotClient,
  schema,
  casing: "snake_case",
});
