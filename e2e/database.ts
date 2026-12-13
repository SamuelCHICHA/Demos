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

/** Moves a debate so it is live now, or already over with `ended`. */
export async function moveDebate(
  debateId: number,
  { ended = false }: { ended?: boolean } = {},
) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  try {
    await (ended
      ? sql`
          update debates set starts_at = now() - interval '2 hours',
            ends_at = now() - interval '1 hour'
          where id = ${debateId}`
      : sql`
          update debates set starts_at = now() - interval '1 minute',
            ends_at = now() + interval '1 hour'
          where id = ${debateId}`);
  } finally {
    await sql.end();
  }
}

/** Marks a subtext as having gathered its co-signers. */
export async function qualifySubtext(subtextId: number) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  try {
    await sql`update subtexts set qualified_at = now() where id = ${subtextId}`;
  } finally {
    await sql.end();
  }
}

/**
 * Moves a proposal in co-writing to its final vote, which then ends in
 * three days: subtext votes are closed.
 */
export async function startFinalVote(proposalId: number) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  try {
    await sql`
      update proposals set status = 'voting',
        ends_at = now() + interval '3 days'
      where id = ${proposalId} and status = 'building'`;
  } finally {
    await sql.end();
  }
}

/** Ends a proposal's final vote now, so its results can be frozen. */
export async function endFinalVote(proposalId: number) {
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  try {
    await sql`
      update proposals set status = 'result',
        ends_at = now() - interval '1 second'
      where id = ${proposalId} and status = 'voting'`;
  } finally {
    await sql.end();
  }
}

/**
 * Makes the account with this email a moderator of an area, given as
 * "commune:75056", as the add-moderator script does.
 */
export async function makeModerator(email: string, areaKey: string) {
  const [level, code] = areaKey.split(":");
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  try {
    await sql`
      insert into moderators (user_id, area_id)
      select u.id, a.id from "user" u, areas a
      where u.email = ${email.toLowerCase()}
        and a.level::text = ${level!} and a.code = ${code!}`;
  } finally {
    await sql.end();
  }
}
