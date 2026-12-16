// Runs before every integration and contract test file, inside the Workers runtime.
// Each test file gets its own empty storage, so the migrations are applied per file.
import { applyD1Migrations, env } from "cloudflare:test";
import { afterEach, beforeAll } from "vitest";
import { blockOutsideFetch, resetFetchMocks } from "../helpers/fetch-mock";

beforeAll(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
  blockOutsideFetch();
});

afterEach(() => resetFetchMocks());
