import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    // Turns the files in src/routes into src/routeTree.gen.ts. It must come before React.
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    tailwindcss(),
  ],
  server: {
    // In dev the front end and the Worker run on different ports; the proxy makes them one origin.
    proxy: { '/api': 'http://localhost:8787', '/calendar': 'http://localhost:8787' },
  },
})
