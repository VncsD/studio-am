# studio_am

Order scheduling and a simple cash book for a home-based pastry business, driven by a **Telegram bot with an LLM** and a **mobile-first PWA**.

> Built for one real user, a pastry chef who runs her whole business over WhatsApp. All data and branding in this repository are fictional.

## What it does

- **Log orders by chatting**: *"Carla, bolo + 100 docinhos, sábado à tarde, 90 reais"* → the bot parses it, asks for confirmation and schedules it.
- **Track payments**: deposit → delivered → paid. A "to collect" list shows delivered orders not fully paid and what has been registered.
- **Reminders**: a daily bot summary at 08:00 and a subscribed `.ics` feed in the iPhone Calendar.
- **Receipt scanning**: send a photo of a grocery receipt → the LLM lists the items → she marks which ones are personal → business and personal spending are booked separately.
- **Dashboard**: sales vs. expenses, profit, spending by category, orders still to collect.

## Stack

React 19 · Vite · TanStack Router/Query · Tailwind + shadcn/ui · Recharts · Hono on Cloudflare Workers · D1 + Drizzle · R2 · Queues · Claude Haiku · Telegram

## Docs

Start with [`CLAUDE.md`](CLAUDE.md), then [`docs/`](docs/):
[product vision](docs/01-product-vision.md) · [architecture](docs/02-architecture.md) · [data model](docs/03-data-model.md) · [bot](docs/04-bot.md) · [design](docs/05-design.md) · [backlog](docs/06-backlog.md) · [decisions](docs/07-decisions.md) · [setup and costs](docs/08-setup-and-costs.md)

## Development

Requires Node 22.19+ and pnpm.

```sh
pnpm install
pnpm db:reset   # recreates the local database with fictional data (erases what is there)
pnpm dev        # web on :5173, API on :8787
pnpm bot:dev    # brings the messages of the development bot to the local API
pnpm test
pnpm lint       # pnpm format fixes what it can
pnpm typecheck
```

## Status

🚧 The app (part 1) is live. Next: the Telegram bot (part 2).

## License

MIT (code only).
