import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    // In dev the front end and the Worker run on different ports; the proxy makes them one origin.
    proxy: { '/api': 'http://localhost:8787' },
  },
})
