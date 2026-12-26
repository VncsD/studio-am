# 06 · Backlog

Legend: `[ ]` to do · `[x]` done · **AC** = acceptance criteria

Development is split into parts, built in order. Part 0 is the base for all the others. The PWA comes before the bot because it does not depend on Meta and proves the order rules before an LLM is involved.

## Workflow

One task = one branch = one PR, one task at a time:

1. **Plan:** the main session explains the approach and the why.
2. **Build:** the main session writes the code with Vinícius.
3. **Test:** see **When to test** below.
4. **Review:** the `reviewer` subagent (read-only) checks money, security and the project rules.
5. **Approve:** Vinícius tries it and merges, once the CI check is green.

Step 4 applies to money, status, security and bot changes. Small UI or docs changes skip it.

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
- [ ] Meta for Developers app with WhatsApp Cloud API and the test number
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
- [ ] Weekly D1 backup to R2 (postponed, ADR 058)
- [ ] Automatic deploy from `main`
- [ ] **AC:** she uses it in production for one week

---

## Part 2: WhatsApp + bot

### 2.1 WhatsApp webhook
- [x] `GET /webhook/whatsapp` (Meta verification)
- [x] `POST /webhook/whatsapp`: signature, allowlist, dedupe, enqueue, `200`
- [x] `lib/whatsapp.ts`: send text
- [ ] Local tunnel (`cloudflared`) to test with the test number
- [ ] **AC:** a message sent to the test number reaches the queue consumer

### 2.2 Orders
- [ ] `lib/llm.ts`: Claude Haiku call with structured output
- [ ] `create_order` (text and forwarded): date + **period**; amount = already paid; asks about payment when missing
- [ ] `complete_order`: with and without amount; always asks about payment and only completes when she confirms it is fully paid; disambiguation across several orders
- [ ] `register_payment` and `cancel_order`
- [ ] `query_receivables` ("quem tá me devendo?"): name, phone and amount registered; read only
- [ ] Match her answer (text or emoji) to the options of the question, without the LLM
- [ ] An answer only counts for a question asked before it was sent: compare Meta's timestamp, since the queue may change the order
- [ ] One pending question at a time: a new request waits until the current one is confirmed, cancelled or expired
- [ ] Period question when missing
- [ ] Pending-action flow: summary + Confirm/Edit/Cancel
- [ ] Cost guards from `08-setup-and-costs.md`: `max_tokens`, low effort, daily call cap, usage log
- [ ] Fictional message fixtures + parser regression test (run by hand, never in CI)
- [ ] **AC:** ≥ 90% accuracy on 30 sample messages; nothing saved without confirmation

### 2.3 Daily summary
- [ ] Cron (08:00 São Paulo): today + next 48 hours; normal reply if the window is open, template otherwise
- [ ] Utility template submitted and approved by Meta
- [ ] **AC:** the 08:00 summary lists the right orders

### 2.4 Release
- [ ] Bot number (the test one, see ADR 049) and its secrets in `prod`; `/webhook/*` reachable without the Access login
- [ ] **AC:** she logs and closes orders by message for one week

---

## Part 3: Financial

### 3.1 Cash book
- [ ] Domain: manual entries (expenses and other income), reversals, `is_personal` (tested)
- [ ] Screen: Caixa (Ateliê/Pessoal filter)
- [ ] Bot intent: `create_expense` (text)
- [ ] **AC:** business profit equals completed sales + other income − business expenses; personal spending shows separately; deposits on open orders never appear in the cash book

### 3.2 Receipts
- [ ] `receipts` and `receipt_items` tables; R2 for photos
- [ ] **Receipt photo:** vision extraction (store, date, total, items) + personal-item suggestions
- [ ] Bot flow: numbered list → she marks personal items ("os sugeridos", "nenhum", "todos" or numbers) → business × personal summary → confirm
- [ ] Group items by (personal, category) into entries; reconcile against the receipt total
- [ ] Receipt fixtures: **made-up or fully anonymized** images only
- [ ] Screen: receipt details with items

### 3.3 Dashboard (d3)
- [ ] Prototype of the Caixa screen and the Início summary
- [ ] Aggregation endpoints (by month, by category, to collect, deposits on hand)
- [ ] Charts: completed sales vs. expenses by month, spending by category, profit, to collect, deposits on hand
- [ ] Orders per month and average ticket (orders are descriptive, so there is no product ranking)
- [ ] Demo mode with fictional data (for the portfolio README/GIF)
- [ ] **AC:** she understands the month just by looking at the dashboard

---

## Part 4: Extras

- [ ] Bot queries (`query_agenda`, `query_finance`)
- [ ] Financial summary via WhatsApp (weekly/monthly)
- [ ] Web push in the PWA
- [ ] CSV export
- [ ] Customer CSV import
- [ ] Recipe costing (future idea)
