# Contributing to Demos

Thank you for wanting to help! Demos is built in the open, and every
contribution counts, from a typo fix to a new feature.

By taking part, you agree to follow our [Code of Conduct](CODE_OF_CONDUCT.md).

## Before you start

- For a small fix, open a pull request directly.
- For a larger change or a new feature, please open an issue first, so we can
  agree on the approach before you spend time on it.

## Setting up

1. Install [Node.js](https://nodejs.org) 24 or later and
   [pnpm](https://pnpm.io).
2. Fork and clone the repository.
3. Install the dependencies with `pnpm install`.
4. Copy `.env.example` to `.env`.
5. Start the database and prepare it: `pnpm db:up`, `pnpm db:migrate`,
   then `pnpm db:seed`.
6. Start the app with `pnpm dev`.

## Changing the database

1. Edit the tables in `src/db/schema.ts`.
2. Run `pnpm db:generate` to create a migration in `drizzle/`, and read the
   SQL it produced.
3. Run `pnpm db:migrate` to apply it, and commit the schema and migration
   together. Never edit a migration that has already been merged.

## Making a change

1. Create a branch from `main` with a short, descriptive name, such as
   `fix-proposal-title` or `add-debate-replies`.
2. Keep each pull request focused on one change.
3. Add or update tests next to the code you change (`*.test.ts` files). New
   pages also need an entry in `e2e/accessibility.spec.ts`.
4. Before you push, run `pnpm check`. It runs ESLint, the TypeScript checker,
   Prettier and the tests. The same checks run automatically on every pull
   request, and they must pass before merging. Run `pnpm format` to fix
   formatting automatically.
5. Write commit messages in English, in the imperative mood, for example
   "Add a report button to comments".
6. Open a pull request that explains what you changed and why.

## Guidelines

- **Accessibility:** new screens must follow RGAA, the French accessibility
  standard. Use semantic HTML, label every form field, and check keyboard
  navigation.
- **Language:** the interface is in French for the Paris pilot. Code, comments
  and documentation are in English.
- **Privacy:** never log or store anything that could link a ballot to a
  person. If in doubt, ask in the pull request.

## Licence of contributions

Demos is licensed under the [AGPL-3.0](LICENSE). By submitting a contribution,
you agree that it is released under the same licence.
