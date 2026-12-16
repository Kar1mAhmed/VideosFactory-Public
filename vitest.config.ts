// Three test projects (docs/engineering/testing.md):
//   unit         Node, pure functions: *.test.ts next to the code (src/worker, shared)
//   integration  the Worker in the Workers runtime (Miniflare) with a real D1 (all migrations) and R2:
//                tests/integration/** and tests/contract/**
//   ui           React components in jsdom with Testing Library: src/web/**/*.test.tsx
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";
import { TEST_PUBLIC_ORIGIN, TEST_SETUP_CODE } from "./tests/helpers/test-env.ts";

const BLANK_SECRETS = Object.fromEntries(
  [
    "ELEVENLABS_API_KEY",
    "R2_ACCESS_KEY_ID",
    "R2_SECRET_ACCESS_KEY",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "META_APP_ID",
    "META_APP_SECRET",
    "META_CONFIG_ID",
    "INSTAGRAM_APP_ID",
    "INSTAGRAM_APP_SECRET",
    "TIKTOK_CLIENT_KEY",
    "TIKTOK_CLIENT_SECRET",
    "TOKEN_KEY",
  ].map((name) => [name, ""]),
);

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          environment: "node",
          include: ["src/worker/**/*.test.ts", "shared/**/*.test.ts"],
        },
      },
      {
        plugins: [
          cloudflareTest(async () => ({
            wrangler: { configPath: "./wrangler.jsonc" },
            // Never reach a real Cloudflare account from a test.
            remoteBindings: false,
            miniflare: {
              // A fixed stand-in for the built dashboard (dist/client), so tests do not depend on a build.
              assets: { directory: "./tests/fixtures/assets", binding: "ASSETS" },
              bindings: {
                SETUP_CODE: TEST_SETUP_CODE,
                // Never the live address from wrangler.jsonc: links an outside service fetches are built on this.
                PUBLIC_ORIGIN: TEST_PUBLIC_ORIGIN,
                // Every other secret is blanked, so a value in a local .dev.vars can never reach a test
                // (the Worker treats an empty string as not set).
                ...BLANK_SECRETS,
                // Read by tests/setup/workers.ts, which applies them to the empty D1 of each test file.
                TEST_MIGRATIONS: await readD1Migrations("./migrations"),
              },
            },
          })),
        ],
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.ts", "tests/contract/**/*.test.ts"],
          setupFiles: ["./tests/setup/workers.ts"],
          // Password hashing is 100,000 PBKDF2 rounds per sign-in; on a busy machine or CI runner
          // the default 5 s is not enough and tests fail for no reason.
          testTimeout: 30_000,
          hookTimeout: 60_000,
        },
      },
      {
        test: {
          name: "ui",
          environment: "jsdom",
          // Next to the components once they live in src/web/ui/; tests/ui/ holds the tests of today's src/web/ui.tsx.
          include: ["src/web/**/*.test.{ts,tsx}"],
          setupFiles: ["./tests/setup/ui.ts"],
          // jsdom renders are slow when the whole suite runs in parallel on a busy machine.
          testTimeout: 15_000,
        },
      },
    ],
  },
});
