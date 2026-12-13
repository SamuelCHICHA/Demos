# Demos

Demos is an open civic platform where citizens propose ideas, debate them and
vote on them, from their neighbourhood up to their country. The first pilot
runs in Paris, France.

During the pilot, votes are **advisory and secret**: they show what residents
think, but they do not bind any public body.

## Principles

- **Open by default.** The code is free software, and anyone can check how
  votes are counted.
- **Secret ballots.** Ballots are stored apart from user accounts, so nobody
  can link a vote to a person.
- **Moderation protects the debate, never the outcome.** Moderators remove
  abuse, not opinions, and every action is logged publicly.
- **Data stays in Europe.** The platform is hosted by a French provider.
- **Accessible to everyone.** The interface follows RGAA, the French
  accessibility standard.

## Tech stack

| Layer      | Choice                                        |
| ---------- | --------------------------------------------- |
| Language   | TypeScript                                    |
| Web app    | Next.js (App Router), installable as a PWA    |
| Styling    | Tailwind CSS                                  |
| Components | React Aria Components (Adobe)                 |
| Languages  | next-intl, French texts in `messages/fr.json` |
| Database   | PostgreSQL 18 with Drizzle ORM                |
| Sign-in    | Better Auth, with a code sent by email        |
| Login      | Better Auth with email and phone codes (soon) |
| Code style | ESLint and Prettier                           |

## Getting started

You need [Node.js](https://nodejs.org) 24 or later, [pnpm](https://pnpm.io)
and [Docker](https://www.docker.com/products/docker-desktop/).

```bash
pnpm install
cp .env.example .env   # then set BETTER_AUTH_SECRET and BALLOT_KEY (openssl rand -base64 32)
pnpm db:up
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Then open <http://localhost:3000>.

The local database runs in Docker on port 5433, so it does not clash with
another PostgreSQL on the default port. Its data is kept between restarts.

`pnpm db:seed` loads the community rulebook and the areas tree: the world,
Europe, France, and its 18 régions, 101 départements and 34,875 communes, from
INSEE's [Code officiel géographique 2026](data/cog-2026/README.md).
It also stores each area's name without accents for the commune search, so
run it again after `pnpm db:migrate` whenever you pull new migrations. It only
changes what is out of date.

Votes are kept apart, in the ballot box's own database: see
[how votes stay secret](docs/ballot-box.md).

## Moderators

People apply at `/moderation/apply` for an area where they live. The team,
whose email addresses are listed in `ADMIN_EMAILS`, checks each person's
identity by video call or in person, then approves them at
`/admin/moderators`. No identity document is uploaded or stored.

Anyone with a confirmed phone can contest a decision once. Three other
moderators of the area, drawn at random, uphold or reverse it by majority.
After a contested decision, any other moderator can call a vote to remove the
moderator who made it: it lasts 7 days, and the moderator is removed if at
least half of the votes say yes, with at least 3 voters. Decisions, appeals
and removal votes all appear in the public moderation log.

## Useful commands

| Command                 | What it does                                     |
| ----------------------- | ------------------------------------------------ |
| `pnpm dev`              | Starts the development server                    |
| `pnpm build`            | Builds the app for production                    |
| `pnpm lint`             | Checks the code with ESLint                      |
| `pnpm test`             | Runs the tests with Vitest                       |
| `pnpm test:e2e`         | Checks pages and accessibility in a browser      |
| `pnpm typecheck`        | Checks the TypeScript types                      |
| `pnpm format`           | Formats every file with Prettier                 |
| `pnpm db:up`            | Starts the local database and Mailpit in Docker  |
| `pnpm db:down`          | Stops the local database (data is kept)          |
| `pnpm db:generate`      | Creates a migration after a schema change        |
| `pnpm ballots:generate` | The same, for the ballot box's database          |
| `pnpm db:migrate`       | Applies pending migrations, ballot box included  |
| `pnpm db:seed`          | Fills the database with the data it needs        |
| `pnpm db:studio`        | Opens Drizzle Studio to browse the data          |
| `pnpm moderator:add`    | Makes someone a moderator: `<email> region:11`   |
| `pnpm check`            | Runs lint, type, format checks and tests at once |

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and
our [Code of Conduct](CODE_OF_CONDUCT.md) first.

## Licence

- **Code:** [GNU Affero General Public License v3.0](LICENSE)
  (AGPL-3.0-only). If you run a modified version of Demos as a public service,
  you must share your changes under the same licence.
- **Texts written by citizens** on the platform (proposals, subtexts,
  arguments): [Creative Commons Attribution-ShareAlike 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
  (CC BY-SA 4.0). Anyone may reuse and adapt them, provided they credit the
  author and share their version under the same licence.

## Emails in development

The app sends no real emails locally. Mailpit, started by `pnpm db:up`,
catches them all: open http://localhost:8025 to read the sign-in codes.
No SMS provider is chosen yet, so with `SMS_TRANSPORT=mailpit` text messages
arrive there too, addressed to `<number>@sms.localhost`.
