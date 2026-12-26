# 06 · Backlog

Legend: `[ ]` to do · `[x]` done · **AC** = acceptance criteria

---

## Phase 0: Planning and foundation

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
- [ ] Public GitHub repository `studio-am` with secret scanning enabled

### 0.3 Monorepo
- [ ] pnpm workspaces: `apps/web`, `apps/api`, `packages/shared`
- [ ] Shared `tsconfig`, Biome, Vitest
- [ ] `.gitignore` with `.dev.vars`, `brand/`, `.wrangler/`; `wrangler.toml` holds no secrets or phone numbers
- [ ] Placeholder logo + icon generation script (`brand/` → fallback to placeholder)
- [ ] MIT `LICENSE`
- [ ] **AC:** `pnpm lint`, `pnpm test` and `pnpm dev` work from the root; no secret or real data is tracked by git

---

## Phase 1: Orders MVP

### 1.1 API and database
- [ ] Hono "hello world" Worker + `wrangler dev`
- [ ] D1 `dev` + Drizzle: `customers`, `orders`, `order_payments`, `ledger_entries`, `pending_actions`, `processed_messages`
- [ ] Zod schemas in `packages/shared`
- [ ] Domain (tested): create order with deposit, register payment, deliver, **complete** (books the sale in the same `db.batch()`), cancel, correct a completed order, reopen
- [ ] Routes `/api/orders` (list by date/status, create, edit, pay, deliver, complete, cancel, correct, reopen) and `/api/receivables`
- [ ] Fictional seed data
- [ ] **AC:** tests cover every transition; completing creates exactly 1 sale entry with the total received; cancelling never touches the cash book; correcting 180 to 170 leaves R$ 170 in the original month

### 1.2 WhatsApp webhook
- [ ] `GET /webhook/whatsapp` (Meta verification)
- [ ] `POST /webhook/whatsapp`: signature, allowlist, dedupe, enqueue, `200`
- [ ] `lib/whatsapp.ts`: send text and reply buttons
- [ ] Local tunnel (`cloudflared`) to test with the test number
- [ ] **AC:** a message sent to the test number reaches the queue consumer

### 1.3 Bot: orders
- [ ] `lib/llm.ts`: Claude Haiku call with structured output
- [ ] `create_order` (text and forwarded): date + **period**; amount = already paid; asks about payment when missing
- [ ] `complete_order`: with and without amount; always asks about payment and only completes when she confirms it is fully paid; disambiguation across several orders
- [ ] `register_payment` and `cancel_order`
- [ ] Period question with buttons when missing
- [ ] Pending-action flow: summary + Confirm/Edit/Cancel
- [ ] Fictional message fixtures + parser regression test
- [ ] **AC:** ≥ 90% accuracy on 30 sample messages; nothing saved without confirmation

### 1.4 PWA: agenda
- [ ] Vite + React + TanStack Router/Query + Tailwind + shadcn/ui with the tokens from `05-design.md`
- [ ] Montserrat + Inter (`@fontsource`); pt-BR strings in `src/i18n/pt-BR.ts`
- [ ] Screens: Hoje, Agenda, **A cobrar** (Cobrar → `https://wa.me/<phone>`, no text), Order details, New order
- [ ] Correct or reopen a completed order (app only)
- [ ] PWA: manifest, icons, install on the iPhone home screen
- [ ] **AC:** she can create, deliver, complete and chase an order from her iPhone

### 1.5 Reminders
- [ ] Daily summary cron (08:00 São Paulo): today + next 48 hours; normal reply if the window is open, template otherwise
- [ ] Utility template submitted and approved by Meta
- [ ] `GET /calendar/:token.ics`: non-cancelled orders as period blocks, with `VALARM` 48 hours before
- [ ] Settings screen with the subscribe link
- [ ] **AC:** a new order shows up in her iPhone Calendar with its alert; the 08:00 summary lists the right orders

### 1.6 Deploy
- [ ] Cloudflare Access in front of the app
- [ ] `prod` environment (D1, secrets, real bot number, real brand from `brand/`)
- [ ] `/webhook/*` and `/calendar/*` reachable without the Access login
- [ ] Weekly D1 backup to R2
- [ ] Automatic deploy from `main`
- [ ] **AC:** she uses it in production for one week

---

## Phase 2: Cash book and receipts

- [ ] Domain: manual entries (expenses and other income), reversals, `is_personal` (tested)
- [ ] `receipts` and `receipt_items` tables; R2 for photos
- [ ] **Receipt photo:** vision extraction (store, date, total, items) + personal-item suggestions
- [ ] Bot flow: numbered list → she marks personal items ([Os sugeridos] [Nenhum] [Todos] or numbers) → business × personal summary → confirm
- [ ] Group items by (personal, category) into entries; reconcile against the receipt total
- [ ] Receipt fixtures: **made-up or fully anonymized** images only
- [ ] Bot intents: `create_expense` (text), `query_receivables` ("quem tá me devendo?")
- [ ] Screens: Caixa (Ateliê/Pessoal filter), receipt details with items
- [ ] **AC:** the month's cash book equals completed sales − business expenses; personal spending shows separately; deposits on open orders never appear in the cash book

## Phase 3: Dashboard (d3)

- [ ] Aggregation endpoints (by month, by category, to collect, deposits on hand)
- [ ] Charts: completed sales vs. expenses by month, spending by category, profit, to collect, deposits on hand
- [ ] Orders per month and average ticket (orders are descriptive, so there is no product ranking)
- [ ] Demo mode with fictional data (for the portfolio README/GIF)
- [ ] **AC:** she understands the month just by looking at the dashboard

## Phase 4: Extras

- [ ] Bot queries (`query_agenda`, `query_finance`)
- [ ] Financial summary via WhatsApp (weekly/monthly)
- [ ] Web push in the PWA
- [ ] CSV export
- [ ] Customer CSV import
- [ ] Recipe costing (future idea)
