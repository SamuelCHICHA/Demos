// Entry point for `pnpm db:seed`.
import { client } from "./index";
import { seed } from "./seed";

seed()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => client.end());
