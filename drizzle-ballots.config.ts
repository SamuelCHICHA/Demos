import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

// The ballot box's own database. Load local settings when the file exists.
if (existsSync(".env")) process.loadEnvFile(".env");

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/ballot-box/schema.ts",
  out: "./drizzle-ballots",
  dbCredentials: {
    url: process.env.BALLOT_DATABASE_URL!,
  },
  casing: "snake_case",
  strict: true,
  verbose: true,
});
