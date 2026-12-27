# 02 · Architecture

## Overview

```
                 User's iPhone
   ┌──────────────┬───────────────┬──────────────┐
   │  Telegram    │  PWA (Safari) │  Calendar    │
   └──────┬───────┴───────┬───────┴──────┬───────┘
          │ messages      │ HTTPS        │ subscribes .ics
          ▼               ▼              │
   (to be designed) Cloudflare Access    │
          │               │              │
          ▼               ▼              ▼
   ┌─────────────────────────────────────────────┐
   │      apps/api: Cloudflare Worker (Hono)     │
   │  bot messages (to be designed)              │
   │  /api/*  (RPC for the PWA)                  │
   │  GET /calendar/:token.ics                   │
   │  cron: reminders, summaries, backup         │
   └──────┬──────────┬───────────┬───────────────┘
          │          │           │
          ▼          ▼           ▼
        D1 (SQL)   R2 (photos,  Claude Haiku
                   backups)     (parsing, vision)
```

The front end (`apps/web`) is served as static assets by the same Worker, behind Cloudflare Access. Only `/api/*`, `/calendar/*` and `/webhook/*` run the Worker; any other path is a file, or `index.html`.

## Stack

### Front end: `apps/web`
| Piece | Choice | Notes |
|---|---|---|
| Base | React 19 + Vite + TypeScript | |
| Routing | TanStack Router | type-safe, file-based routes |
| Server state | TanStack Query + Hono RPC client (`hc`) | types inferred from the API |
| Styling | Tailwind CSS + shadcn/ui | tokens in `05-design.md` |
| Forms | React Hook Form + Zod | schemas from `packages/shared` |
| Dates | date-fns + pt-BR locale | |
| Charts | d3 | financial dashboard |
| PWA | static manifest + icons | no service worker for now (ADR 053) |

### Back end: `apps/api`
| Piece | Choice | Notes |
|---|---|---|
| Runtime | Cloudflare Workers | `nodejs_compat` flag |
| Framework | Hono | portable (Node, Bun, Deno, Lambda) |
| Validation | Zod + @hono/zod-validator | |
| Queue | Cloudflare Queues | async webhook processing |
| Scheduling | Cron Triggers | reminders, summaries, backup |
| AI | Claude Haiku (`@anthropic-ai/sdk`) | structured output + vision |
| Bot | Telegram | connection to be designed (ADR 064) |

### Data
| Piece | Choice |
|---|---|
| Database | Cloudflare D1 (SQLite) |
| ORM | Drizzle ORM + drizzle-kit (versioned migrations) |
| Files | Cloudflare R2 (receipt photos, deleted after 30 days; weekly backups) |

## Repository layout

```
studio-am/
├── CLAUDE.md
├── docs/
├── apps/
│   ├── web/                # React + Vite (PWA)
│   │   └── src/i18n/       # pt-BR UI strings
│   └── api/                # Hono on Workers
│       ├── src/
│       │   ├── routes/     # webhook, api, calendar
│       │   ├── bot/        # intents, prompts, pt-BR messages
│       │   ├── domain/     # business rules (orders, cash book, receipts)
│       │   ├── db/         # Drizzle schema and queries (isolates D1)
│       │   ├── jobs/       # queue consumer, crons
│       │   └── lib/        # telegram, llm, ics
│       ├── wrangler.toml   # no secrets
│       └── test/fixtures/  # fictional messages and receipts
├── packages/
│   └── shared/             # Zod schemas, types, money/date formatting
└── brand/                  # git-ignored: real logo/icons, used only at deploy
```

`db/` isolates D1 access (a future move to Postgres touches only that folder). `domain/` imports neither Hono nor D1, so it can be tested as pure functions.

**Transactions:** D1 rejects `BEGIN TRANSACTION`, so Drizzle's `db.transaction()` fails. Read first, compute in `domain/`, then write everything in one atomic `db.batch([...])`.

## App API

The PWA calls it through Hono RPC (`AppType`). Bodies are validated with the schemas from `packages/shared`.

| Route | Action |
|---|---|
| `GET /api/orders?from&to&status` | list, by due date and period |
| `POST /api/orders` | create |
| `GET /api/orders/:id` | details and payments |
| `PATCH /api/orders/:id` | edit details |
| `POST /api/orders/:id/payments` | register a payment |
| `PATCH /api/orders/:id/payments` | correct or remove payments |
| `POST /api/orders/:id/{deliver,complete,cancel,reopen}` | change the status; `deliver` and `complete` need `payment` (`null` when nothing was received) |
| `GET /api/customers` | every customer, to choose from in the order form |
| `PATCH /api/customers/:id` | fix a name or phone |
| `GET /api/calendar` | path of the calendar feed, for the Settings screen |
| `GET /api/receivables` | delivered orders, not fully paid |

Errors are `{ "error": "<code>" }`, e.g. `invalid_status` or `customer_name_taken`. The front end turns the code into a pt-BR message.

**Repeated requests:** the client chooses the id (ULID) of a new order or payment. Sent again after a lost answer, the same id is not saved twice (ADR 052).

**Batch reads:** inside `db.batch()`, D1 returns rows as objects, so a join that selects two columns with the same name loses one of them. Use separate queries there.

## Bot messages

To be designed by Vinícius. The questions to answer are under "Telegram bot" in `07-decisions.md`.

## Notifications

| Channel | Cost | Use |
|---|---|---|
| Daily bot summary at 08:00 | free | main reminder: today's orders + next 48 hours |
| `.ics` feed in the iPhone Calendar | free | second reminder, 48 hours before (see below) |
| Web push (PWA on the home screen) | free | in-app alerts (part 4) |

### Daily summary

- Cron at `0 11 * * *` (11:00 UTC = 08:00 in `America/Sao_Paulo`).
- Lists today's orders, then those due in the next 48 hours. Sent only when there is at least one order.
- It does not depend on when the iPhone refreshes the calendar feed.

### `.ics` feed and periods

She works with **periods**, not times. In the feed, each order becomes an event in its period block:

| Period | Calendar block |
|---|---|
| Morning (manhã) | 08:00–12:00 |
| Afternoon (tarde) | 13:00–18:00 |
| Evening (noite) | 18:00–21:00 |

Alert (`VALARM`): **48 hours before the start of the period**. iOS decides when to refresh a subscribed calendar, so an order logged at short notice may arrive late; the daily summary covers that case. Test alerts on her iPhone in part 0. Event title: `🎂 Carla · Bolo + 100 docinhos`. Each event keeps the order's id, so a change updates it instead of adding another. Cancelled orders leave the feed; delivered and completed ones stay as history, without the alert. The feed has no phones and no amounts, since anyone with the address can read it.

## Security

- **App:** Cloudflare Access (one-time code by email), only her email and the developer's.
  - Access protects the `workers.dev` address, screens and API alike. Any other address the Worker gets needs its own Access application; until then the API refuses it.
  - The API also checks the signature of that login on every request (`src/access.ts`). If Access is off or not configured, it answers `401` instead of showing her customers.
  - When the login expires, Access answers `401` to the app, which asks her to open it again.
- **Public paths:** `/calendar/*` stays outside the Access login, because the iPhone Calendar cannot sign in. A secret token protects it. Whatever the bot needs open comes with its design.
- **`.ics` feed:** `/calendar/<ICS_TOKEN>.ics`. A wrong or missing token gets `404`, and so does everything while `ICS_TOKEN` is not set or has fewer than 32 characters. Production does not log requests, nor errors of this path, because the address is the secret. To rotate it, change the secret and subscribe again.
- **Secrets:** `wrangler secret put` (`ANTHROPIC_API_KEY`, `ICS_TOKEN`, `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`); locally in `.dev.vars` (git-ignored).

## Environments

| | dev | prod |
|---|---|---|
| Database | D1 `studio-am-dev` | D1 `studio-am-prod` |
| Brand | placeholder | real logo from `brand/` |
| Login | none (`ACCESS = "off"`) | Cloudflare Access |
| Runs | `wrangler dev` (local D1/R2) | `pnpm deploy:prod`; later, automatic from `main` |

## Backup and data export

- **Weekly cron** (postponed, ADR 058): exports D1 to JSON/CSV in R2.
- **Export screen** in the app: downloads orders and cash-book entries as CSV (opens in Excel/Numbers).
