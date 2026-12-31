# 06 · Backlog

Legend: `[ ]` to do · `[x]` done · **AC** = acceptance criteria

Development is split into parts, built in order. Part 0 is the base for all the others. The PWA comes before the bot because it does not depend on a messaging service and proves the order rules before an LLM is involved.

## Workflow

Vinícius owns the product and the architecture. Claude turns the approved design into working software (ADR 063).

| Step | Who |
|---|---|
| **1. Design:** the problem, the flows, the layers and services, how they connect, and what happens when each one fails | Vinícius draws it first; Claude asks questions, points out risks and gives options when asked |
| **2. Tasks:** small ones, each with its acceptance criterion | Claude writes them; Vinícius approves the list once |
| **3. Build:** code, tests, review, merge and deploy, one task = one branch = one PR | Claude, without waiting for an approval at each step |
| **4. Report:** what was delivered, what was not tested, and the updated diagram if a connection changed | Claude |

Until every item of **Quality gates** below is done, step 3 stops at a green PR, and Vinícius merges it.

### When Claude stops and asks

- The design does not answer the question, or the work needs to depart from it.
- It costs money, or needs a new account or service.
- It touches secrets, login or who can access what.
- It deletes or rewrites data that already exists, including migrations that do so.
- It changes a money or order status rule.
- A gate fails and the fix is not clear. A gate is never turned off or loosened to get a change through.

### Quality gates

They run by themselves, because Claude reviewing its own code can repeat its own mistake.

- [x] CI on every PR: lint, typecheck, tests and build
- [x] GitHub refuses to merge into `main` while the CI is not green, and refuses direct pushes
- [ ] Main flows tested in a real browser in the CI, with fictional data: create, pay, deliver, complete and cancel an order; edit a customer
- [ ] Deploy from `main` after the CI passes (needs a private place for the real logo, and a Cloudflare token limited to this project)
- [ ] Check after each deploy: the app answers, the login still protects it, the calendar works. If not, go back to the previous version and tell Vinícius. Migrations must keep the previous version working, because going back does not undo them
- [ ] **AC:** a PR broken on purpose cannot be merged, and a broken deploy is undone without anyone acting

The `reviewer` subagent (read-only) also checks money, status, security and bot changes, and a PR is only opened after its `PASS`. Small UI or docs changes skip it. The steps are under "Finishing a task" in `CLAUDE.md`.

### When to test

| Change | Tests |
|---|---|
| Money calculation or cash-book write, order status transition, webhook/calendar security, bot parsing | `tester` subagent, from the docs and not from the code; around 10 cases |
| Schemas, migrations, validation, routes, other logic of our own | the main session writes a few, only for rules we created |
| Bug fix | one test that reproduces the bug |
| UI, styles, copy, config, docs, refactors | no new tests; the existing ones must pass |

One example per way of failing, each rule tested once in the layer that owns it, and no tests for what Zod, Drizzle, SQLite or TypeScript already guarantee.

---

## Part 0: Base

### 0.1 Open decisions
- [ ] Close the open questions in `07-decisions.md`
- [x] Component library, palette and typography (`05-design.md`)
- [x] Validate palette and icon with the user
- [ ] Test a static `.ics` subscription on her iPhone (does the 48-hour alert fire? how long do updates take?)

### 0.2 Accounts and infrastructure

Manual steps and costs: `08-setup-and-costs.md`.

- [ ] Cloudflare account; install and log in to `wrangler`
- [ ] Telegram bot, created with BotFather
- [ ] Anthropic API key
- [x] Public GitHub repository `studio-am` with secret scanning enabled

### 0.3 Monorepo
- [x] pnpm workspaces: `apps/web`, `apps/api`, `packages/shared`
- [x] Shared `tsconfig`, Biome, Vitest
- [x] `.gitignore` with `.dev.vars`, `brand/`, `.wrangler/`; `wrangler.toml` holds no secrets or phone numbers
- [x] Placeholder logo + icon generation script (placeholder by default; `brand/` with `USE_BRAND=1`)
- [x] MIT `LICENSE`
- [x] GitHub Actions: lint, typecheck, tests and build on every PR
- [x] **AC:** `pnpm lint`, `pnpm test` and `pnpm dev` work from the root; no secret or real data is tracked by git

### 0.4 API and database
- [x] Hono "hello world" Worker + `wrangler dev`
- [x] Local D1 + Drizzle: `customers`, `orders`, `order_payments`, `ledger_entries`, `pending_actions`, `processed_messages`
- [x] Zod schemas in `packages/shared` (orders; cash book and LLM schemas come with parts 3 and 2)
- [x] Domain, main flow (tested): create order with deposit, register payment, deliver, **complete** (books the sale in the same `db.batch()`), cancel
- [x] Domain, corrections (tested): correct a completed order, reopen, edit order details
- [x] Routes `/api/orders` (list by date/status, create, edit, pay, deliver, complete, cancel, correct, reopen) and `/api/receivables`; a repeated customer name or phone returns a clear error
- [x] Fictional seed data: `pnpm db:reset`
- [x] **AC:** tests cover every transition; completing creates exactly 1 sale entry with the total received; cancelling never touches the cash book; correcting 180 to 170 leaves R$ 170 in the original month

---

## Part 1: PWA

### 1.1 Order screens
- [x] Clickable prototype of the five screens (private design canvas)
- [x] User feedback on the prototype
- [x] App shell: TanStack Router + Tailwind with the tokens from `05-design.md`, bottom menu, blank screens
- [x] TanStack Query + Hono RPC client
- [ ] shadcn/ui with the first component that needs it
- [x] Montserrat + Inter (`@fontsource`); pt-BR strings in `src/i18n/pt-BR.ts`
- [x] Screen: Pedidos (overdue, today and coming days, with a day filter)
- [x] Screen: Order details, with cancel
- [x] Order details actions: register payment, deliver, complete
- [x] Screens: **A cobrar** (name, phone and amount registered), New order, Edit order
- [x] Correct or reopen a completed order (app only)
- [x] Repeated requests never save an order or payment twice
- [x] PWA: manifest and icons
- [x] Tablet and desktop layouts (`05-design.md`, Breakpoints)
- [x] Install on the iPhone home screen (after the deploy)
- [x] Customer autocomplete in the order form; a new customer needs a phone
- [x] Customer list, and editing a name or phone
- [ ] **AC:** she can create, deliver, complete and chase an order from her iPhone

### 1.2 Calendar (after 1.3: the iPhone needs a public address to subscribe to)
- [x] `GET /calendar/:token.ics`: non-cancelled orders as period blocks, with `VALARM` 48 hours before
- [x] Settings screen with the subscribe link
- [x] **AC:** a new order shows up in her iPhone Calendar with its alert

### 1.3 Deploy
- [x] Cloudflare Access in front of the app; the API checks the login too
- [x] `prod` environment (D1, secrets, real brand from `brand/`)
- [x] `/calendar/*` reachable without the Access login
- [x] D1 backup to R2 (daily, in step 3.0)
- [ ] Automatic deploy from `main`
- [ ] **AC:** she uses it in production for one week

---

## Part 2: Telegram bot

> Built from these docs. When it is done, Vinícius draws the architecture from memory, to check what they learned (ADR 068).

### 2.1 Connection
- [x] Webhook: secret, allowlist, private chats only; message to the queue and `200` at once
- [x] Queue consumer: answers each message once, and tries again when something fails
- [x] `pnpm bot:dev`: talk to the development bot without a public address
- [x] Remove the WhatsApp code and the `WHATSAPP_*` settings
- [x] In the database, rename the `whatsapp` source (→ `bot`) and `wa_message_id` (→ `message_id`). It rebuilds tables that already hold data, the cash book included (approved by Vinícius)
- [ ] **AC:** a message to the bot gets an answer, and one from anybody else gets none

### 2.2 Orders
- [x] `lib/llm.ts`: Claude Haiku call with structured output
- [x] `create_order` (typed or pasted): date + **period**; amount = already paid; asks about payment when missing
- [x] `complete_order`: with and without amount; always asks about payment and only completes when she confirms it is fully paid; disambiguation across several orders
- [x] `register_payment` and `cancel_order`
- [x] `query_receivables` ("quem tá me devendo?"): name, phone and amount registered; read only
- [x] Buttons for the options (`callback_query`, also in the `allowed_updates` of the webhook), with the same secret and allowlist checks
- [x] Tell her when a message starts to fail, and when the bot gives up on it
- [x] Match her answer (button, text or emoji) to the options of the question, without the LLM
- [x] An answer only counts for a question asked before it was sent: compare the time of the message, in case they arrive out of order
- [x] One pending question at a time: a new request waits until the current one is confirmed, cancelled or expired
- [x] Period question when missing
- [x] Pending-action flow: summary + Confirm/Edit/Cancel
- [x] Cost guards from `08-setup-and-costs.md`: `max_tokens`, low effort, daily call cap, usage log
- [x] Fictional message fixtures + parser regression test (run by hand, never in CI)
- [x] **AC:** ≥ 90% accuracy on 30 sample messages; nothing saved without confirmation

### 2.3 Daily summary
- [x] Cron (08:00 São Paulo): today + next 48 hours
- [x] **AC:** the 08:00 summary lists the right orders

### 2.4 Release
- [ ] Link to the order when she asks to correct a completed one (needs the address of the app)
- [x] Bot and its secrets in `prod`
- [ ] **AC:** she logs and closes orders by message for one week

---

## Part 3: Financial

### 3.0 Sales dashboard and backup (first, ADR 077)
- [x] `GET /api/sales`: sales of each month (number and amount) and the total of customers
- [x] Screen: Início, with the totals of the year, the monthly charts and a year selector
- [x] Daily backup of D1 to R2, and a tested way to restore it
- [ ] Turn the backup on in production (needs R2 enabled by hand), and try a restore with a remote database
- [ ] **AC:** a sale of 180 corrected to 170 counts as 1 sale of R$ 170 in the original month; a reopened order counts as none; an empty database restored from a backup equals the original
- [ ] Later: compare the years in one chart

### 3.1 Cash book
- [ ] Domain: manual entries (expenses and other income), reversals, `is_personal` (tested)
- [ ] Screen: Caixa (Ateliê/Pessoal filter)
- [ ] Bot intent: `create_expense` (text)
- [ ] Bot intent: `query_expenses`: the current month so far, business and personal apart; only when she asks
- [ ] **AC:** business profit equals completed sales + other income − business expenses; personal spending shows separately; deposits on open orders never appear in the cash book

### 3.2 Receipts
- [ ] `receipts` and `receipt_items` tables; R2 for photos, deleted after 30 days (R2 lifecycle rule)
- [ ] **Receipt photo:** vision extraction (store, date, total, items) + personal-item suggestions
- [ ] Bot flow: numbered list → she marks personal items ("os sugeridos", "nenhum", "todos" or numbers) → business × personal summary → confirm
- [ ] Group items by (personal, category) into entries; reconcile against the receipt total
- [ ] Receipt fixtures: **made-up or fully anonymized** images only
- [ ] Screen: receipt details with items

### 3.3 Dashboard (Recharts)
- [ ] Prototype of the Caixa screen and the Início summary
- [ ] Aggregation endpoints (by month, by category, to collect, deposits on hand)
- [ ] Charts: completed sales vs. expenses by month, spending by category, profit, to collect, deposits on hand
- [ ] Orders per month and average ticket (orders are descriptive, so there is no product ranking)
- [ ] Demo mode with fictional data (for the portfolio README/GIF)
- [ ] **AC:** she understands the month just by looking at the dashboard

---

## Part 4: Extras

- [x] Bot query: `query_agenda` (brought forward, ADR 076)
- [ ] Bot query: `query_finance`
- [ ] Expense summary of several months via the bot
- [ ] Web push in the PWA
- [ ] CSV export
- [ ] Customer CSV import
- [ ] Recipe costing (future idea)
