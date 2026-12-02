import { configDefaults, defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  test: { environment: 'node', exclude: [...configDefaults.exclude, 'e2e/**'] },
  // Mirror tsconfig's "@/*" path alias so modules under test can use it.
  resolve: {
    alias: { '@': fileURLToPath(new URL('.', import.meta.url)) },
  },
})
