import { defineConfig } from 'drizzle-kit'

// Only generates the SQL files. Wrangler applies them (`pnpm db:migrate`).
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/db/schema.ts',
  out: './migrations',
})
