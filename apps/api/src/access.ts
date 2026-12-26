import { createMiddleware } from 'hono/factory'
import { verifyWithJwks } from 'hono/jwt'

/**
 * Only lets in requests signed by our Cloudflare Access application.
 *
 * Access already asks for the login before a request gets here. This second check is for the day it
 * is off or misconfigured: without a valid signature, or without the settings to check it, the
 * answer is 401. Only `ACCESS = "off"`, set for local development, skips it.
 *
 * `ctx.access`, the ready-made way, does not exist in a Worker that also serves static files.
 */
export const requireAccess = createMiddleware<{ Bindings: Env }>(async (c, next) => {
  if (c.env.ACCESS === 'off') return next()

  const { ACCESS_TEAM_DOMAIN: domain, ACCESS_AUD: aud } = c.env
  const token = c.req.header('Cf-Access-Jwt-Assertion')
  if (!domain || !aud || !token) return c.json({ error: 'signed_out' }, 401)

  try {
    await verifyWithJwks(
      token,
      {
        jwks_uri: `https://${domain}/cdn-cgi/access/certs`,
        allowedAlgorithms: ['RS256'],
        // `aud` is the id of our application: a login to another one does not count.
        verification: { iss: `https://${domain}`, aud },
      },
      // Cloudflare replaces the keys every few weeks, so fetching them on every request is a waste.
      { cf: { cacheEverything: true, cacheTtl: 300 } },
    )
  } catch (error) {
    // Hono names its token errors "Jwt…". Anything else, like failing to get the keys, is a 500.
    if (error instanceof Error && error.name.startsWith('Jwt')) {
      return c.json({ error: 'signed_out' }, 401)
    }
    throw error
  }
  return next()
})
