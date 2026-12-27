# studio_am: context for Claude Code

This file is loaded automatically by Claude Code. It summarizes the project and points to the full documentation in `docs/`.

## What it is

**studio_am** is a personal system for a home-based pastry chef (cakes and sweets) who handles every customer over WhatsApp. It has two jobs:

1. **Order scheduling and reminders**: log orders (via a Telegram bot + LLM or directly in the app), see the agenda, get reminders, and track who still has to pay.
2. **Bookkeeping helper (simple cash book)**: log expenses (groceries, packaging…), with personal and business spending kept apart, plus finished sales, and see a summary on a dashboard.

- **User:** a single person (the pastry chef), on an **iPhone**. **The UI and the bot speak Brazilian Portuguese (pt-BR).**
- **Developer:** Vinícius, front-end dev (React, d3), learning back-end and edge computing.
- **Public repository** (portfolio). Everything in the repo is in English; the real user's data and brand never are (see rule 9).

## Read before implementing

| Document | Contents |
|---|---|
| `docs/01-product-vision.md` | problem, user, features, flows, out of scope |
| `docs/02-architecture.md` | stack, diagram, calendar feed, security, environments |
| `docs/03-data-model.md` | tables, money/date rules, order lifecycle, cash book, receipts |
| `docs/04-bot.md` | bot intents, confirmations, example conversations (pt-BR) |
| `docs/05-design.md` | palette (tokens), typography, components, screens, placeholder brand |
| `docs/06-backlog.md` | backlog in parts, workflow, acceptance criteria |
| `docs/07-decisions.md` | decision log (ADRs), open questions, public-repo rules |
| `docs/08-setup-and-costs.md` | manual setup steps (accounts, purchases) and running costs |

## Stack (summary)

- **Monorepo:** pnpm workspaces (`apps/web`, `apps/api`, `packages/shared`)
- **Front (`apps/web`):** React 19 + Vite + TypeScript, TanStack Router, TanStack Query, Tailwind CSS + shadcn/ui, React Hook Form + Zod, date-fns (pt-BR locale), d3, vite-plugin-pwa
- **Back (`apps/api`):** Cloudflare Workers + Hono, Zod + @hono/zod-validator, Hono RPC (`hc`), Cloudflare Queues, Cron Triggers
- **Data:** Cloudflare D1 (SQLite) + Drizzle ORM / drizzle-kit; Cloudflare R2 for receipt photos and backups
- **AI:** Claude Haiku (Anthropic SDK) with structured output; vision for receipt photos
- **Bot:** Telegram (ADR 064), waiting for Vinícius's design. The WhatsApp code still in `apps/api` is not used
- **Auth:** Cloudflare Access (app), allowlist (bot), secret token (`.ics` feed)
- **Quality:** Vitest + `@cloudflare/vitest-plugin`, Biome
- **Deploy:** Workers Builds or GitHub Actions; `dev` and `prod` environments

## Non-negotiable rules

1. **Money is always integer cents** (`INTEGER`). Never floats. Format only at the edges (`Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`).
2. **Timestamps are UTC** (ISO 8601) in the database. Calendar dates are `YYYY-MM-DD`. Display in `America/Sao_Paulo` only in the UI and bot messages.
3. **Cash-book entries are never deleted or edited.** Corrections are reversal entries. See `docs/03-data-model.md`.
4. **A sale enters the cash book only when its order is completed** (delivered + fully paid), as a single entry with the total. Deposits and partial payments live in `order_payments`, not in the cash book.
5. **The bot always asks for confirmation** before saving anything the LLM interpreted.
6. **The webhook returns `200` immediately** and processes through a Queue (slow webhooks are sent again).
7. **Verify that every webhook call is authentic** and ignore senders outside the allowlist.
8. **Domain Zod schemas live in `packages/shared`** and are reused by the front end, the back end and LLM-output validation.
9. **Public repository:** never commit real data (customers, phone numbers, messages, receipt photos), the real brand or logo, secrets (`.dev.vars` is git-ignored) or phone numbers. Fixtures and seeds use **fictional** data. See "Public repository" in `docs/07-decisions.md`.
10. **Personal expenses** (`is_personal`) are recorded but **never count toward the business profit**.

## Conventions

- **Code, comments, commits and docs in English; UI copy and bot messages in pt-BR.** The glossary in `docs/03-data-model.md` maps the two (Pedido = `Order`, Lançamento = `LedgerEntry`…).
- Keep pt-BR strings in one place per app (e.g. `apps/web/src/i18n/pt-BR.ts`, `apps/api/src/bot/messages.ts`), not scattered through components.
- React components in PascalCase; hooks start with `use`; one component per file.
- Conventional Commits (`feat:`, `fix:`, `docs:`…).
- Every money or status rule has a unit test: one per rule, not one per value. Follow "When to test" in `docs/06-backlog.md`.
- When a task in `docs/06-backlog.md` is done, tick it and log any deviation in `docs/07-decisions.md`.

## Finishing a task

1. Implement it, then run lint, typecheck, tests and build.
2. If it matches the `tester` description, run it. Fix the bugs it reports in production code. Never change what its tests expect to make them pass; if a test contradicts the docs, say so in the PR.
3. If it matches the `reviewer` description, save the diff and give it the path along with the task:
   `mkdir -p .claude/tmp && git add -N . && git diff $(git merge-base main HEAD) > .claude/tmp/review.diff`
4. On `VERDICT: FAIL`, fix and review again, at most 2 rounds. Then stop and ask Vinícius.
5. Open the PR only after `VERDICT: PASS`, or when no review applies. Write the verdict and any MINOR left open in the description.

## Working with Vinícius

- **Vinícius owns the product and the architecture; Claude delivers** (ADR 063). Follow the workflow in `docs/06-backlog.md`.
- **In design:** do not hand over a finished design for approval. Let Vinícius draw first, then ask questions, point out risks and what is missing, and explain the technology involved (React hooks, Hono, Workers, Cloudflare services, Drizzle), which they are learning. Give options and a recommendation when asked.
- **In delivery:** build the approved tasks without asking at each step. Stop only in the cases under "When Claude stops and asks" there. Merge only once all the quality gates are done; until then, Vinícius merges.
- **After delivery:** report in plain words what changed and how the parts connect, not only what the PR contains.
- One task per branch; `reviewer` subagent for money, status, security and bot changes, `tester` only when "When to test" there calls for it; no other subagents unless Vinícius asks.
- Keep costs low (`docs/08-setup-and-costs.md`): never run tests against the real Anthropic API without asking.
