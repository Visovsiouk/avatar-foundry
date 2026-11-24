import { defineConfig } from "vitest/config";
import path from "path";

/**
 * The live suite: tests that call fal for real.
 *
 * A standalone config rather than a merge of the default one — `mergeConfig`
 * concatenates `include`, which would drag the whole unit suite along and
 * defeat the point.
 *
 * These cost money and need the network, so they must never run as a side
 * effect of `npm test`. They earn their place by covering the one thing mocks
 * cannot: whether a prompt actually gets the right answer out of the model.
 * The self-check prompt shipped a version that confidently reported one bow
 * in a picture of two, and only a real call could show that.
 *
 *   FAL_E2E_KEY=... npm run test:live
 */
export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["src/tests/live/**/*.test.ts"],
    // A real round-trip to the vision router, not a mocked promise.
    testTimeout: 120_000,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
