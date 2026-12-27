# 08 · Setup and costs

Steps that need a person (accounts, purchases, approvals), and what the system costs to run. Prices checked on 2026-12-26; confirm before paying.

## Manual steps

### Before the parts that need them
- [x] Create the public GitHub repository and enable secret scanning
- [x] Create a Cloudflare account
- [x] Run `wrangler login` (step 0.4)
- [ ] Create an Anthropic Console account with a `studio-am` workspace, set its spend limit, create its API key (step 2.2)
- [ ] Create a Meta for Developers app with WhatsApp, and add the developer's phone as a test recipient (step 2.1)
- [ ] Subscribe to the test `.ics` on the user's iPhone and report whether the alert fires
- [x] Validate palette and icon with the user

### Before production (steps 1.3 and 2.4)
- [ ] Buy a domain only if `workers.dev` turns out not to be enough, and point its DNS to Cloudflare
- [ ] Only if the test number is not enough (ADR 049): get a number for the bot that receives SMS or calls (no new SIM needed) and is not in use on WhatsApp, and register it with Meta
- [ ] Add a payment method at Meta (needed for the daily template)
- [ ] Submit the daily-summary template for approval
- [x] Enable Cloudflare Access (the free plan asks for a card)
- [ ] Enable R2 (also goes through a checkout)
- [ ] Enter secrets with `wrangler secret put`; never paste them in chat or commit them
- [ ] Put the real logo in `brand/` (one `.svg` or `.png` with "logo" in its name)
- [ ] On the user's iPhone: install the PWA, subscribe to the calendar, save the bot's contact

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

### Connect WhatsApp (step 2.1)

> **Do not follow:** the bot is moving to Telegram (ADR 064).

At [Meta for Developers](https://developers.facebook.com/apps), in this order:

1. Create an app with the use case **Connect with customers through WhatsApp**, and a business portfolio when asked. Do not use the real brand name.
2. **API Setup**: a test number comes ready. Add both phones as recipients (**To**), confirm each with the code sent to it, and send the test message. Note the **Phone number ID**.
3. **App settings → Basic**: the **App secret**.
4. [Business settings](https://business.facebook.com/latest/settings) → **System users**: add one, assign it the app and the WhatsApp account with full control, and generate a token with `whatsapp_business_messaging` and `whatsapp_business_management`. Prefer a token that never expires: with 60 days, the bot stops when it runs out.
5. Create the queue (`wrangler queues create studio-am-messages`) and the secrets, each with `wrangler secret put <NAME> --env prod`, which asks for the value without showing it: `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` (made up), `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ALLOWLIST`. Then `pnpm deploy:prod`.
6. Zero Trust → the app → **Manage public paths**: add `/webhook/*` and save.
7. Back at Meta, **Configuration**: callback URL `https://<the app's address>/webhook/whatsapp`, the same verify token, and subscribe to the `messages` field.
8. Send "oi" to the test number: the bot answers. If it does not and the logs show code `131030`, Meta does not recognize the recipient: check how the number was added in step 2, with or without the extra 9.

## Costs

| Item | Cost | When |
|---|---|---|
| Cloudflare Workers, D1, Queues, R2, Access | free at this scale | n/a |
| Domain `.com.br` (optional) | about R$ 40/year | step 1.3 |
| Bot number | free (Meta's test number) | step 2.1 |
| WhatsApp daily summary | about R$ 0.035 each, up to ~R$ 1.10/month (third-party figure) | step 2.4 |
| WhatsApp bot replies | 1,000 free per month | n/a |
| Claude Haiku 5.5 | US$ 0.10 / 1M input tokens, US$ 0.50 / 1M output tokens | step 2.2 |

Claude estimate: 500 calls a month at 3,000 input and 500 output tokens each is about US$ 0.28.

## Keeping costs low

### Anthropic API (the bot)
- **Hard stop:** a workspace spend limit of US$ 5/month, and auto-reload off. When the limit is reached, requests fail instead of costing more; the bot tells her to use the app.
- **In code:** Haiku only, low effort, `max_tokens` on every call, at most 100 LLM calls a day. Button taps and the daily summary never call the LLM.
- At that daily cap, a whole month of text messages would cost about US$ 1.65 (same token assumption). Receipt photos use more tokens; measure them in part 3.
- The parser regression test calls the real API, so it runs by hand, never in CI.
- Max, Ultra and Team plans include monthly API credits that can be claimed in the claude.ai billing settings; Free and Pro do not.

### Claude Code (development)
- Sign in with the subscription and **never export `ANTHROPIC_API_KEY` in the shell**: Claude Code would bill the API instead. The app's key lives only in `.dev.vars` and `wrangler secret`.
- Keep extra usage turned off, so reaching the plan's limit pauses work instead of charging more.
- One task per session, `/clear` between tasks, no parallel agent teams. `tester` and `reviewer` run on Sonnet and only when the workflow asks for them.
- Check with `/usage`.

## Sources

- [WhatsApp pricing (Meta)](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)
- [Brazil WhatsApp rates (third party)](https://chatmaxima.com/pt-br/whatsapp-api-pricing/brazil/)
- [Claude Haiku 5.5](https://platform.claude.com/docs/en/models/haiku-5-5/overview)
- [API credits for subscribers](https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers)
- [Workspace spend limits](https://platform.claude.com/docs/en/manage-claude/workspaces)
- [Queues on the free plan](https://developers.cloudflare.com/changelog/post/2026-02-04-queues-free-plan/)
- [R2 pricing](https://developers.cloudflare.com/r2/pricing)
- [Access plans](https://www.cloudflare.com/plans/sase-zero-trust.md)
- [`.br` domain price](https://teletime.com.br/14/10/2026/br-6-milhoes/)
