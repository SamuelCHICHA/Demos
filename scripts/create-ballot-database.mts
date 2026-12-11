// Creates the ballot box's database on a development or test server, where
// it lives next to the main one. In production it is created beforehand,
// with its own user, which the main database's user can't read.
import postgres from "postgres";

const url = process.env.BALLOT_DATABASE_URL;
if (!url) throw new Error("BALLOT_DATABASE_URL is not set: see .env.example");

const target = new URL(url);
const name = decodeURIComponent(target.pathname.slice(1));
const server = new URL(url);
server.pathname = "/postgres";

const sql = postgres(server.href, { max: 1, onnotice: () => {} });
try {
  const [found] = await sql`select 1 from pg_database where datname = ${name}`;
  if (!found) {
    await sql.unsafe(`create database "${name.replaceAll('"', '""')}"`);
    console.log(`Created the ballot database "${name}".`);
  }
} finally {
  await sql.end();
}
