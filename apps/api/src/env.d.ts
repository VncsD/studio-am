// Set with `wrangler secret put`, so `wrangler types` does not know about them.
interface Env {
  /** Production only, e.g. `my-team.cloudflareaccess.com`. */
  ACCESS_TEAM_DOMAIN?: string
  /** Production only: the "Application Audience (AUD) Tag" of the Access application. */
  ACCESS_AUD?: string
  /** The secret part of the calendar address. Changing it cuts off everyone who has the old one. */
  ICS_TOKEN?: string
}
