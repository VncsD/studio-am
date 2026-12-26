import { defineConfig } from 'vitest/config'

// Each workspace is a Vitest project, so `pnpm test` at the root runs them all.
export default defineConfig({
  test: { projects: ['apps/*', 'packages/*'] },
})
