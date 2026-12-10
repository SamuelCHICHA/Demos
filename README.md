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
| Database   | PostgreSQL with Drizzle ORM (coming soon)     |
| Login      | Better Auth with email and phone codes (soon) |
| Code style | ESLint and Prettier                           |

## Getting started

You need [Node.js](https://nodejs.org) 24 or later and
[pnpm](https://pnpm.io).

```bash
pnpm install
pnpm dev
```

Then open <http://localhost:3000>.

## Useful commands

| Command          | What it does                                     |
| ---------------- | ------------------------------------------------ |
| `pnpm dev`       | Starts the development server                    |
| `pnpm build`     | Builds the app for production                    |
| `pnpm lint`      | Checks the code with ESLint                      |
| `pnpm test`      | Runs the tests with Vitest                       |
| `pnpm typecheck` | Checks the TypeScript types                      |
| `pnpm format`    | Formats every file with Prettier                 |
| `pnpm check`     | Runs lint, type, format checks and tests at once |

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
