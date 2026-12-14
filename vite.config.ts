import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // `npm run dev` has no Vercel functions, so send /api/* (price history) to the live deployment.
    // Only ticker symbols are sent.
    proxy: {
      '/api': { target: 'https://papergains-phi.vercel.app', changeOrigin: true },
    },
  },
  test: {
    globals: true,
    environment: 'node',
  },
})
