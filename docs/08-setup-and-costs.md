# 08 · Setup and costs

Steps that need a person (accounts, purchases, approvals), and what the system costs to run. Prices checked on 2026-12-26; confirm before paying.

## Manual steps

### Before coding (phase 0)
- [ ] Create the public GitHub repository and enable secret scanning
- [ ] Create a Cloudflare account and run `wrangler login`
- [ ] Create an Anthropic Console account, add credit, set a spend limit, create an API key
- [ ] Create a Meta for Developers app with WhatsApp, and add the developer's phone as a test recipient
- [ ] Subscribe to the test `.ics` on the user's iPhone and report whether the alert fires
- [x] Validate palette and icon with the user

### Before production (step 1.6)
- [ ] Buy the domain (if chosen) and point its DNS to Cloudflare
- [ ] Get a phone number for the bot, not in use on another WhatsApp account, and register it with Meta
- [ ] Add a payment method at Meta (needed for the daily template)
- [ ] Submit the daily-summary template for approval
- [ ] Enable R2 (may ask for a card) and Cloudflare Access
- [ ] Enter secrets with `wrangler secret put`; never paste them in chat or commit them
- [ ] Put the real logo in `brand/`
- [ ] On the user's iPhone: install the PWA, subscribe to the calendar, save the bot's contact

## Costs

| Item | Cost | When |
|---|---|---|
| Cloudflare Workers, D1, Queues, R2, Access | free at this scale | n/a |
| Domain `.com.br` (optional) | about R$ 40/year | step 1.6 |
| Prepaid SIM for the bot | varies by carrier; keep the line active | step 1.6 |
| WhatsApp daily summary | about R$ 0.035 each, up to ~R$ 1.10/month (third-party figure) | step 1.6 |
| WhatsApp bot replies | 1,000 free per month | n/a |
| Claude Haiku 5.5 | US$ 0.10 / 1M input tokens, US$ 0.50 / 1M output tokens | phase 1.3 |

Claude estimate: 500 calls a month at 3,000 input and 500 output tokens each is about US$ 0.28.

## Sources

- [WhatsApp pricing (Meta)](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)
- [Brazil WhatsApp rates (third party)](https://chatmaxima.com/pt-br/whatsapp-api-pricing/brazil/)
- [Claude Haiku 5.5](https://platform.claude.com/docs/en/models/haiku-5-5/overview)
- [Queues on the free plan](https://developers.cloudflare.com/changelog/post/2026-02-04-queues-free-plan/)
- [R2 pricing](https://developers.cloudflare.com/r2/pricing)
- [Access plans](https://www.cloudflare.com/plans/sase-zero-trust.md)
- [`.br` domain price](https://teletime.com.br/14/10/2026/br-6-milhoes/)
