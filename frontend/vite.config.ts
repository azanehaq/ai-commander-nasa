import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// TRANSIT is a fully static game: no backend, no proxy, no environment variables.
export default defineConfig({
  base: './', // relative asset paths, so the build runs from any folder or iframe
  publicDir: false, // public/ only holds the old presentation deck; keep it out of the game build
  build: { modulePreload: { polyfill: false } }, // drops Vite's only fetch() call; single bundle, so not needed
  plugins: [react(), tailwindcss()],
  server: { port: 5173, host: '127.0.0.1' },
  preview: { port: 4173, host: '127.0.0.1' },
})
