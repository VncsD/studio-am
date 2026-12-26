// The API must stay closed whenever Cloudflare Access did not vouch for the request.
import { env } from 'cloudflare:workers'
import { sign } from 'hono/jwt'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { app } from './app'

const DOMAIN = 'fictional.cloudflareaccess.com'
const AUD = 'our-app'
const prod = { ...env, ACCESS: undefined, ACCESS_TEAM_DOMAIN: DOMAIN, ACCESS_AUD: AUD }

const newKeys = async () => {
  const algorithm = {
    name: 'RSASSA-PKCS1-v1_5',
    modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]),
    hash: 'SHA-256',
  }
  const pair = (await crypto.subtle.generateKey(algorithm, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair
  const jwk = async (key: CryptoKey) => ({
    ...((await crypto.subtle.exportKey('jwk', key)) as JsonWebKey),
    kid: 'key-1',
    alg: 'RS256',
  })
  return { privateKey: await jwk(pair.privateKey), publicKey: await jwk(pair.publicKey) }
}
const ours = await newKeys()
const someoneElses = await newKeys()

const now = () => Math.floor(Date.now() / 1000)
const token = (claims: object = {}, keys = ours) =>
  sign(
    { iss: `https://${DOMAIN}`, aud: [AUD], exp: now() + 60, ...claims },
    keys.privateKey,
    'RS256',
  )

const status = async (jwt?: string, bindings: object = prod) => {
  const headers = jwt ? { 'Cf-Access-Jwt-Assertion': jwt } : undefined
  return (await app.request('/api/customers', { headers }, bindings)).status
}

beforeEach(() => {
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
    expect(String(url)).toBe(`https://${DOMAIN}/cdn-cgi/access/certs`)
    return Response.json({ keys: [ours.publicKey] })
  })
})
afterEach(() => vi.restoreAllMocks())

it('lets in a request signed for this application', async () => {
  expect(await status(await token())).toBe(200)
})

it.each([
  ['no token', async () => undefined],
  ['a login to another application', () => token({ aud: ['another-app'] })],
  ['an expired login', () => token({ exp: now() - 60 })],
  ['a signature that is not from Access', () => token({}, someoneElses)],
])('refuses %s', async (_, jwt) => {
  expect(await status(await jwt())).toBe(401)
})

it('refuses everyone while Access is not configured', async () => {
  expect(await status(await token(), { ...prod, ACCESS_AUD: undefined })).toBe(401)
})
