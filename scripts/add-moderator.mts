// Makes someone a moderator of an area, until moderators can sign up.
// Usage: pnpm moderator:add person@example.fr region:11
import { eq } from "drizzle-orm";

import { user } from "../src/db/auth-schema";
import { db } from "../src/db/index";
import { addModerator } from "../src/db/moderation";

const [email, area] = process.argv.slice(2);
if (!email || !area) {
  console.error(
    "Usage: pnpm moderator:add <email> <level:code>, like region:11",
  );
  process.exit(1);
}
const [person] = await db
  .select({ id: user.id })
  .from(user)
  .where(eq(user.email, email.toLowerCase()));
if (!person) {
  console.error("No account with this email address.");
  process.exit(1);
}
const id = await addModerator(person.id, area);
console.log(
  id ? `Moderator #${id} added.` : "Already a moderator of this area.",
);
process.exit(0);
