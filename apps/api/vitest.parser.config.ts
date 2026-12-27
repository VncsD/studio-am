import { defineConfig } from 'vitest/config'

// `pnpm bot:parser`: calls the real Claude API, which costs money. So it runs by hand, and neither
// `pnpm test` nor the CI knows about it.
export default defineConfig({
  test: {
    root: import.meta.dirname,
    include: ['test/parser.suite.ts'],
    testTimeout: 120_000,
    // Otherwise Vitest hides the report when the test passes.
    silent: false,
    disableConsoleIntercept: true,
  },
})
