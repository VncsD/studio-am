# 08 · Setup and costs

Steps that need a person (accounts, purchases, approvals), and what the system costs to run. Prices checked on 2026-12-26; confirm before paying.

## Manual steps

### Before the parts that need them
- [x] Create the public GitHub repository and enable secret scanning
- [x] Create a Cloudflare account
- [x] Run `wrangler login` (step 0.4)
- [ ] Create an Anthropic Console account with a `studio-am` workspace, set its spend limit, create its API key (step 2.2)
- [ ] Create the Telegram bot with BotFather (step 2.1)
- [ ] Subscribe to the test `.ics` on the user's iPhone and report whether the alert fires
- [x] Validate palette and icon with the user

### Before production (steps 1.3 and 2.4)
- [ ] Buy a domain only if `workers.dev` turns out not to be enough, and point its DNS to Cloudflare
- [x] Enable Cloudflare Access (the free plan asks for a card)
- [ ] Enable R2 (also goes through a checkout)
- [ ] Enter secrets with `wrangler secret put`; never paste them in chat or commit them
- [ ] Put the real logo in `brand/` (one `.svg` or `.png` with "logo" in its name)
- [ ] On the user's iPhone: install the PWA, subscribe to the calendar, open the bot on Telegram

### First deploy (step 1.3)

The order matters: Access can only be turned on for a Worker that already exists, so the first version goes up empty and closed.

1. `wrangler login`, and choose the `workers.dev` name of the account (it is part of the address).
2. Create the database (`wrangler d1 create studio-am-prod`), put its id in `wrangler.toml` and apply the migrations.
3. Deploy with the **placeholder** icons: `pnpm build && pnpm --filter @studio-am/api deploy:prod`. Not `pnpm deploy:prod`, which uses the real logo: until step 4, anyone with the address can load the screens. The API answers `401` to everyone.
4. Turn the login on, in the dashboard, under **Zero Trust**:
   - The first time, it asks for a team name (shown on the login page) and a plan. The Free plan asks for a card but does not charge it.
   - **Integrations → Identity providers**: add **One-time PIN**. New accounts do not have it.
   - **Access controls → Applications → Create → Self-hosted and private → Add public hostname**: the full `workers.dev` address of the app, with an empty path. Policy: **Allow**, rule **Emails**, only the two addresses. Application session: 1 month.
5. `wrangler secret put ACCESS_TEAM_DOMAIN --env prod` (only the host, `<team>.cloudflareaccess.com`, without `https://`) and `ACCESS_AUD` (the application's AUD tag). The API starts to answer signed-in requests.
6. Check that a private window gets the login page, then `pnpm deploy:prod` with the real logo.

### Turn the calendar on (step 1.2)

1. Create the token without showing it: `openssl rand -hex 32 | pnpm --filter @studio-am/api exec wrangler secret put ICS_TOKEN --env prod`.
2. Zero Trust → Access controls → Applications → the app → Edit → Destinations → **Manage public paths**: add `/calendar/*`, apply and **save the application**. Only this path skips the login.
3. In a private window, the app must still ask for the login, and `/calendar/x.ics` must answer `404`.

### Connect Telegram (step 2.1)

One bot for development and another for her, so tests never reach her chat. For each one:

1. On Telegram, open **@BotFather**, send `/newbot` and choose a name and a username. The answer brings the **token**, which is the bot's password.
2. In the bot's settings at BotFather, turn off **Allow Groups**.
3. Find the user id (a number) of who may use it, e.g. with **@userinfobot**. It is not the `@username`.

**Development:** copy `apps/api/.dev.vars.example` to `.dev.vars` and fill it in. The secret is any text of ours with letters, numbers, `_` and `-`. Then run `pnpm dev` and, in another terminal, `pnpm bot:dev`. To get the 08:00 summary right away, put your own id in `TELEGRAM_OWNER_USER_ID` and run `pnpm bot:summary`; it goes out once a day.

**Production** (step 2.4):

1. `pnpm --filter @studio-am/api exec wrangler queues create studio-am-messages`, if it does not exist yet.
2. `wrangler secret put` for `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` (create it with `openssl rand -hex 32`), `TELEGRAM_ALLOWED_USER_IDS`, `TELEGRAM_OWNER_USER_ID` (her id, also in the allowlist) and `ANTHROPIC_API_KEY`, all with `--env prod`. Then deploy.
3. In the Access application, under **Manage public paths**, add `/webhook/*` and save. The app must still ask for the login, and a `POST` to `/webhook/telegram` without the secret must answer `401`.
4. Tell Telegram the address, once. `read -rs` keeps the values off the screen and out of the shell history:
   ```sh
   read -rs TOKEN; read -rs SECRET
   curl "https://api.telegram.org/bot$TOKEN/setWebhook" \
     -d "url=https://<app address>/webhook/telegram" \
     -d "secret_token=$SECRET" -d 'allowed_updates=["message","callback_query"]'
   ```
   `getWebhookInfo`, in the same address, shows what is registered and the last delivery error.

### Turn the backup on (step 3.0)

In this order: the deploy fails while the bucket does not exist.

1. In the Cloudflare dashboard, **Storage & databases → R2 → Overview**: finish the checkout. The free monthly amount is included; only what goes over it is charged.
2. Create the private bucket:
   ```sh
   pnpm --filter @studio-am/api exec wrangler r2 bucket create studio-am-backups
   ```
3. `pnpm deploy:prod`.
4. The next day, check that the copy is there (in the dashboard, inside the bucket).

### Restore a backup

For a mistake of the last 7 days, D1 Time Travel is simpler and more precise: `wrangler d1 time-travel --help`. It overwrites the database, so read about it first.

Otherwise, always into a **new** database, so nothing is lost if the copy is not the right one. What was saved after the copy (03:30 of that day) is not in it, so nobody should use the app or the bot until the end. Tried with a local database; not yet with a remote one. From `apps/api`:

1. `pnpm exec wrangler r2 object get studio-am-backups/daily/<day>.sql --remote --file ../../exports/backup.sql`. It has real customer data (`exports/` is git-ignored).
2. `pnpm exec wrangler d1 create studio-am-restored`
3. `pnpm exec wrangler d1 execute studio-am-restored --remote --file ../../exports/backup.sql`
4. Check it: `pnpm exec wrangler d1 execute studio-am-restored --remote --command "SELECT count(*) FROM orders"`.
5. Put its name and id in `[[env.prod.d1_databases]]` of `wrangler.toml`, and run `pnpm deploy:prod` from the root.
6. Delete `exports/backup.sql`.

## Costs

| Item | Cost | When |
|---|---|---|
| Cloudflare Workers, D1, Queues, R2, Access | free at this scale | n/a |
| R2 in detail: 31 writes, 31 reads and about 13 MB a month | free: up to 1 million writes, 10 million reads and 10 GB | step 3.0 |
| Domain `.com.br` (optional) | about R$ 40/year | step 1.3 |
| Telegram bot | free | step 2.1 |
| Claude Haiku 5.5 | US$ 0.10 / 1M input tokens, US$ 0.50 / 1M output tokens | step 2.2 |

Claude estimate: 500 calls a month at 3,000 input and 500 output tokens each is about US$ 0.28. Measured on 2026-12-27: about 2,750 input and 120 output tokens per message, so less than that.

## Keeping costs low

### Anthropic API (the bot)
- **Hard stop:** a workspace spend limit of US$ 5/month, and auto-reload off. When the limit is reached, requests fail instead of costing more; the bot tells her to use the app.
- **In code** (`apps/api/src/lib/llm.ts`): Haiku only, low effort, `max_tokens` on every call, at most 100 LLM calls a day, with the tokens of each day in `llm_usage`. Button taps and the daily summary never call the LLM.
- At that daily cap, a whole month of text messages would cost about US$ 1.65 (same token assumption). Receipt photos use more tokens; measure them in part 3.
- The parser regression test calls the real API, so it runs by hand, never in CI.
- Max, Ultra and Team plans include monthly API credits that can be claimed in the claude.ai billing settings; Free and Pro do not.

### Claude Code (development)
- Sign in with the subscription and **never export `ANTHROPIC_API_KEY` in the shell**: Claude Code would bill the API instead. The app's key lives only in `.dev.vars` and `wrangler secret`.
- Keep extra usage turned off, so reaching the plan's limit pauses work instead of charging more.
- One task per session, `/clear` between tasks, no parallel agent teams. `tester` and `reviewer` run on Sonnet and only when the workflow asks for them.
- Check with `/usage`.

## Sources

- [Claude Haiku 5.5](https://platform.claude.com/docs/en/models/haiku-5-5/overview)
- [API credits for subscribers](https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers)
- [Workspace spend limits](https://platform.claude.com/docs/en/manage-claude/workspaces)
- [Queues on the free plan](https://developers.cloudflare.com/changelog/post/2026-02-04-queues-free-plan/)
- [R2 pricing](https://developers.cloudflare.com/r2/pricing)
- [Access plans](https://www.cloudflare.com/plans/sase-zero-trust.md)
- [`.br` domain price](https://teletime.com.br/14/10/2026/br-6-milhoes/)
