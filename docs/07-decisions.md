# 07 · Decisions and open questions

## Decision log (short ADRs)

| # | Date | Decision | Why |
|---|---|---|---|
| 001 | 2026-12-26 | **Web app (PWA), mobile first**, instead of a native iOS app | avoids the US$ 99/year Apple Developer fee and the need for a Mac; installs from Safari's home-screen option |
| 003 | 2026-12-26 | **Cloudflare Workers + Hono** on the back end (not Next.js) | learn edge/serverless; zero cost; Hono is portable |
| 004 | 2026-12-26 | **D1 + Drizzle** for the database; **R2** for files | built into Workers; Drizzle allows a later move to Postgres |
| 005 | 2026-12-26 | **React + Vite + TanStack Router/Query** on the front end | close to the developer's day-job stack, with type-safe routes |
| 006 | 2026-12-26 | *(superseded by 025)* **Main reminder through an `.ics` feed** in the iPhone Calendar | native alerts, free |
| 007 | 2026-12-26 | **Append-only cash book** (reversals instead of edits/deletes) | trustworthy history |
| 008 | 2026-12-26 | **Customer = name + phone** (lightweight, created from orders) | enough, no friction; the phone shows up in "A cobrar" |
| 009 | 2026-12-26 | **Confirmation required** before saving anything the LLM interpreted | the LLM can get dates and amounts wrong |
| 010 | 2026-12-26 | **Single user**, no multi-tenancy | simplicity; Cloudflare Access for login |
| 011 | 2026-12-26 | **Code and docs in English, UI and bot in pt-BR** | standard practice; the glossary bridges the two |
| 012 | 2026-12-26 | **Orders are descriptive** (no line items); **delivery fee included** in amounts | that's how she already works |
| 013 | 2026-12-26 | *(superseded by 026)* **Amount at creation = deposit (~50%); amount at closing = remainder**; estimated total = deposit × 2 (editable); "pagou tudo" = fully paid upfront | matches the real flow; the bot confirms its reading |
| 014 | 2026-12-26 | *(superseded by 026)* **Closing without an amount only asks if money is still owed**: [Recebi o restante] [Já estava pago] [Vai pagar depois] | covers upfront payment and late payment without friction |
| 015 | 2026-12-26 | **A sale enters the cash book only when the order is completed** (delivered + fully paid), as one entry with the total. Deposits and partials live in `order_payments` | her request: book the sale only when it's finished |
| 016 | 2026-12-26 | **Order status: open → to collect → completed** (or cancelled), with a collections list | chasing payments is a big part of her work |
| 017 | 2026-12-26 | **Cancellation** (rare): only from `open`, with confirmation; the deposit is disregarded and the cash book is untouched | in years of work this has never happened after a deposit |
| 018 | 2026-12-26 | **Delivery by period** (morning/afternoon/evening), no exact time; `.ics` blocks 08–12 / 13–18 / 18–21 | she always agrees on periods |
| 019 | 2026-12-26 | **Palette derived from her brand colors** (teal, lavender, peach) with darker text shades for AA; Montserrat + Inter; shadcn/ui | see `05-design.md` |
| 020 | 2026-12-26 | **Name: studio_am**; **public** GitHub repository (portfolio) | showcase; see "Public repository" below |
| 022 | 2026-12-26 | **Personal vs. business spending, item by item**: receipt photo → LLM lists items and suggests personal ones → she confirms → separate entries per group; personal spending excluded from profit | she buys for home and business on the same receipt |
| 023 | 2026-12-26 | **No real logo or business name in the repo**; placeholder mark committed, real brand in git-ignored `brand/`, applied only at deploy | public repo |
| 024 | 2026-12-26 | **Everything in the repository in English** (README, docs, code, commits) | portfolio aimed at international roles |
| 025 | 2026-12-26 | **Reminders: daily bot summary at 08:00** (today + next 48 hours) plus the `.ics` feed with an alert **48 hours before** | she needs two days' notice; the bot does not depend on when iOS refreshes the feed |
| 026 | 2026-12-26 | **No estimated totals or balances.** The bot always asks about payment when an order is logged and closed; an order completes only when she says it is fully paid. Collections show only the amount registered | the system must not assume anything about money |
| 027 | 2026-12-26 | **Atomic writes use `db.batch()`**, not `db.transaction()` | D1 rejects `BEGIN TRANSACTION` |
| 028 | 2026-12-26 | **Weekly backup ships with the first production release** (was phase 4) | real data exists from that point |
| 029 | 2026-12-26 | **A deposit kept after a cancellation** can be logged by hand as `other` income | complements 017 without a special flow |
| 030 | 2026-12-26 | **Light theme only; no price menu** | not needed |
| 031 | 2026-12-26 | **Completed orders are corrected only in the app.** Saving automatically books a reversal + a new sale on the original date; reversals subtract in every metric | she just edits and saves; the cash book stays append-only and monthly totals stay right; the bot stays simple |
| 032 | 2026-12-26 | **Development in parts: base → PWA → bot → financial** | the PWA does not depend on a messaging service and proves the rules before the LLM |
| 033 | 2026-12-26 | **One main session plus `tester` and `reviewer` subagents**, one task at a time, no agent teams | independent checks at a low token cost; the developer follows every step |
| 034 | 2026-12-26 | **Cost guards:** API workspace limit of US$ 5/month, daily LLM call cap, Haiku only | costs must stay predictable |
| 035 | 2026-12-26 | **`peach-text` darkened** from `#B8583A` to `#94401F` | the old shade had 4.2 contrast on `peach-soft`, below AA |
| 036 | 2026-12-26 | **Start on the free `*.workers.dev` address**; a custom domain only if needed later | zero cost while the PWA is validated; leaving `/calendar/*` public behind Access must be tested there |
| 037 | 2026-12-26 | *(superseded by 038)* **Vitest 4**, not 5 | `@cloudflare/vitest-pool-workers` requires `^4.1` |
| 038 | 2026-12-26 | **`@cloudflare/vitest-plugin` with Vitest 5** | Cloudflare renamed `vitest-pool-workers` to it, and it supports Vitest 5 |
| 039 | 2026-12-26 | **The database also enforces the core rules**: `CHECK`s on values, cents and dates; triggers keep the cash book append-only | a bug in the code cannot corrupt the money history |
| 040 | 2026-12-26 | **Drizzle 0.45 (stable)**, not 1.0 | 1.0 is still a release candidate |
| 041 | 2026-12-26 | **Order payments can be removed when correcting**, always explicitly; amounts are capped at R$ 100.000,00 | a payment registered twice had no honest fix; the cap catches extra zeros before they reach the append-only cash book |
| 042 | 2026-12-26 | **Customer names are unique**, ignoring case and extra spaces, enforced by the database | the bot finds customers by name, so "Carla" must mean one person and never be registered twice by accident |
| 043 | 2026-12-26 | **Fewer, sharper tests:** `tester` only for money, status, security and parsing behavior, around 10 cases per task; one example per way of failing | the suite passed 300 tests before the first business rule, mostly the same rule with different values |
| 044 | 2026-12-26 | **Order writes fail if the order changed since it was read**: the status update checks `updated_at` and yields `NULL` on a mismatch, which rolls back the whole `db.batch()` | D1 has no interactive transactions; without it, a double tap on "Finalizar" could book the same sale twice |
| 045 | 2026-12-26 | **Answers by text or emoji:** each bot question lists its options, and she answers with the text or the emoji of one of them; the code matches it, not the LLM | closer to how she already chats; an unclear answer never saves anything |
| 046 | 2026-12-26 | **The bot handles one question at a time:** she finishes or cancels the current one before starting another | "confirmar" can only mean one thing |
| 047 | 2026-12-26 | **A completed order can be edited** (customer, description, date, period) without touching the cash book | having to reopen it just to fix a typo would move the sale to another month |
| 048 | 2026-12-26 | **Home is the financial summary** (blank until part 3); "Agenda" becomes "Pedidos" and takes over today's deliveries, so there is no separate "Hoje" screen | the summary is what the app should open on; one list of orders is enough |
| 050 | 2026-12-26 | **A delivered order with nothing paid can also be cancelled** (extends 017). Cancelled orders are hidden, never deleted | marked as delivered by mistake, it would be stuck in "A cobrar"; many orders are called off before any payment |
| 051 | 2026-12-26 | **No "Cobrar" button:** the app and the bot list who owes, with name and phone, and she contacts them herself. `query_receivables` moves to part 2 | simplest for now; a read-only answer needs no confirmation |
| 052 | 2026-12-26 | **The client chooses the id of a new order or payment**, and the API does not save the same id twice | on a bad connection the answer can be lost after saving; trying again would count the money twice |
| 053 | 2026-12-26 | **No service worker for now**, only a static manifest (instead of vite-plugin-pwa) | installing on the iPhone does not need one, the app is useless without the API, and a cached page could hide the Cloudflare Access login; to be added with web push (part 4) |
| 054 | 2026-12-26 | **Deploy before the calendar** | the iPhone needs a public address to subscribe to, and she can start using the app sooner |
| 055 | 2026-12-26 | **Responsive: phone, tablet (768px) and desktop (1024px)**, still mobile first. On desktop, an order opens beside its list, and the URL says which one | she may also use a tablet or a computer; going through several orders needs no going back |
| 056 | 2026-12-26 | **A new customer needs a phone** (tightens 008). A customer saved without one is asked for it on the next order; a saved phone is never replaced from an order. The form suggests customers with Base UI's Autocomplete, which shadcn/ui is built on | without a phone she cannot reach who owes her; showing the phones tells apart people with similar names |
| 057 | 2026-12-26 | **The API checks the Access login by itself**, and refuses everyone when it cannot | one wrong setting in the dashboard would otherwise put customer names and phones on the open internet; Access can only be turned on after the first deploy |
| 058 | 2026-12-26 | **No weekly backup yet** (postpones 028) | it is an MVP with one user, and D1 can already go back to any minute of the last 7 days; to be done before the app is relied on every day |
| 059 | 2026-12-26 | **The calendar shows only customer, order and period**, and alerts only for open orders | the iPhone cannot sign in, so a leaked link must reveal as little as possible; a delivered order needs no reminder |
| 060 | 2026-12-26 | **Ajustes is a menu option** (extends 048), not a link on Início | Início is for the financial summary only |
| 061 | 2026-12-26 | **A customer is edited on its own screen**, and the change applies to all of their orders. A phone can be replaced but not removed | an order never overwrites a saved phone (056), so fixing a wrong one needs its own place |
| 063 | 2026-12-26 | **Vinícius designs, Claude delivers:** Vinícius owns the product and the architecture, and Claude builds, tests, reviews, merges and deploys the approved tasks, stopping only in the cases listed in `06-backlog.md`. Merging without Vinícius starts when the quality gates are in place | approving each PR did not help Vinícius understand how the parts connect; decisions belong in the design, and automatic checks protect the delivery |
| 064 | 2026-12-26 | **The bot is on Telegram** | free, needs no company registration, and has chat, notifications and photos ready. Trade-offs: one more app for her, customer messages are pasted instead of forwarded, and conversations are not end-to-end encrypted |
| 065 | 2026-12-27 | **The bot sends the expense summary only when she asks**, with the current month so far. The only message it starts by itself is the 08:00 summary (025) | the morning message stays short and about orders; several months together can come later |
| 066 | 2026-12-27 | **The first bot release handles orders only**; expenses and receipt photos come in part 3 | she can use the bot sooner |
| 067 | 2026-12-27 | **Receipt photos are kept for 30 days at most**; the receipt and its items stay in the database | the photo only serves to check the items |
| 068 | 2026-12-27 | **The bot is built before Vinícius draws it** (exception to 063). Claude follows the docs, and Vinícius draws the architecture at the end, as a test of what they learned | Vinícius's choice, after going through the path of a message together |
| 069 | 2026-12-27 | **Telegram delivers to a webhook, and a queue does the work.** A secret header proves the request is from Telegram, and an allowlist of user ids that it is her. One bot per environment | the webhook has to answer fast and the LLM is slow; a bot has only one webhook address, so tests cannot share hers |
| 070 | 2026-12-27 | **Answers by Telegram button, text or emoji** (extends 045): each option of a question is a button, and typing it still works | one tap, and the button tells exactly which question it answers |
| 071 | 2026-12-27 | **The bot says when it is in trouble:** once when a message starts to fail, and again if it gives up on it | otherwise an order could be lost without her knowing. It cannot warn her while Telegram itself is down |
| 072 | 2026-12-27 | **Vinícius and the pastry chef use the same production bot**, each with their own pending question. The 08:00 summary goes only to her | one bot to look after; an answer from one never confirms an order of the other |
| 073 | 2026-12-27 | **The LLM does not get the list of customers** when an order is created: the code looks up the name, ignoring accents. Two saved names that differ only in accents are still two people (042), so the bot asks which one | less personal data leaves the app, fewer tokens, and the same name always finds the same people |
| 074 | 2026-12-27 | **The LLM does not get the open orders either** (extends 073): it says which name, day and description the message mentions, and the code finds the order, asking when several match | same reasons, and the LLM cannot pick the wrong order by itself |
| 075 | 2026-12-27 | **`TELEGRAM_OWNER_USER_ID` tells the bot who gets the 08:00 summary.** The cron puts it in the queue instead of sending it | two people use the same bot (072), and the summary is only hers; the queue tries again, while a cron only comes back the next day |
| 076 | 2026-12-27 | **The bot lists the open orders** (`query_agenda`, brought forward from part 4), late ones included | she had to open the app to see them, and the 08:00 summary does not show the late ones |
| 077 | 2026-12-31 | **The sales dashboard comes first in part 3**, before expenses and receipts. Months and years are calculated from the cash book, not stored | the sales are already there; a stored total could disagree with the cash book after a correction |
| 078 | 2026-12-31 | **Recharts instead of d3** for the charts. Number of sales and revenue are two charts in one card, not one chart with two scales | the charts are ordinary bars and lines, and Recharts is made of React components; two charts never cross and each keeps a simple scale |
| 079 | 2026-12-31 | **Daily backup to R2, kept for 90 days** (replaces 058). The Worker writes a SQL file by itself, instead of using Cloudflare's export API | Time Travel only covers 7 days and is lost with the database. The export API needs a token that can reach the database from outside; the Worker already has access. SQL is restored with `wrangler`, without code of ours. Limit: the copies are in the same Cloudflare account |

## Open questions

None for now.

## Public repository

The repository is public; **her data and brand are not**:

- **Never commit real data:** customer names and phone numbers, messages, receipt photos. Fixtures and seeds use **fictional** data. Real messages can inspire fixtures, but get rewritten and anonymized first.
- **No real brand:** her logo and business name stay out of the repo (`brand/` is git-ignored). Docs refer to her as "the user" or "the pastry chef".
- **Secrets:** only in `wrangler secret` and `.dev.vars` (git-ignored). Enable GitHub secret scanning.
- **Config:** `wrangler.toml` is committed (D1/R2 IDs are not secrets: they are useless without an API token), but phone numbers, the bot allowlist and tokens come from secrets.
- **License:** MIT for the code.
- **Showcase:** README with screenshots/GIF from **demo mode** (fictional data), an architecture diagram, and this decision log.
