declare namespace Cloudflare {
  interface Env {
    TEST_MIGRATIONS: import('cloudflare:test').D1Migration[]
  }
}

/** The text of a file, given by Vite. */
declare module '*?raw' {
  const text: string
  export default text
}
