// `defineConfig` comes from vitest rather than vite so that the `test` block
// below typechecks; it re-exports vite's own config type with the test options
// merged in.
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  base: './',
  server: {
    // Exposed on the LAN so the app can be opened on a phone during development.
    host: true,
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
})
