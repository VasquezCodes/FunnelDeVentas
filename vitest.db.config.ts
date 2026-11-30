import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// Lo que habla con Postgres, contra un Postgres real (ver test/pg.setup.ts).
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./', import.meta.url)),
      // `server-only` lanza fuera de un Server Component; en los tests no aplica.
      'server-only': fileURLToPath(new URL('./test/vacio.ts', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['lib/**/*.db.test.ts'],
    globalSetup: ['test/pg.setup.ts'],
    fileParallelism: false,
  },
})
