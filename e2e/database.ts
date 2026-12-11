import postgres from "postgres";

// Locally the address is in .env; in CI it is set in the environment.
if (!process.env.DATABASE_URL) process.loadEnvFile(".env");

/**
 * Moves a proposal straight to co-writing, as if it had gathered its
 * co-signers: getting 25 people to co-sign in a test would be slow.
 */
export async function startCoWriting(proposalId: number) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  try {
    await sql`
      update proposals set status = 'building', qualified_at = now()
      where id = ${proposalId} and status = 'framing'`;
  } finally {
    await sql.end();
  }
}
