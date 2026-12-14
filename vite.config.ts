import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // `npm run dev` has no Vercel functions. Set API_PROXY_TARGET to a deployment of your own
    // to send /api/* (price history) there. Only ticker symbols are sent.
    proxy: process.env.API_PROXY_TARGET
      ? { '/api': { target: process.env.API_PROXY_TARGET, changeOrigin: true } }
      : undefined,
  },
  test: {
    globals: true,
    environment: 'node',
  },
})
