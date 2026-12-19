import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  // the components use the modern JSX transform (no `import React`), like Next does
  esbuild: { jsx: 'automatic' },
  resolve: {
    alias: {
      '@': root,
      // `server-only` throws outside Next's server build; tests run on the server, so swap in an empty module.
      'server-only': fileURLToPath(new URL('./tests/helpers/server-only-shim.ts', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 90_000,
  },
})
