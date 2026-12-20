import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

// Database tests: they talk to a local Supabase stack (`npm run db:start`),
// never to production. Kept out of `npm test`, which needs no database.
export default defineConfig(({ mode }) => ({
  test: {
    include: ["tests/db/**/*.test.ts"],
    // .env.test.local is written by scripts/test-db-env.mjs.
    env: loadEnv(mode, process.cwd(), ""),
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
}));
