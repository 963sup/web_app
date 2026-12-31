import { fileURLToPath } from 'node:url'
import { serverScopes } from './architecture.config.mjs'

export default {
  categories: { correctness: 'off' },
  plugins: ['vitest'],
  jsPlugins: [
    {
      name: 'architecture',
      specifier: fileURLToPath(new URL('./tooling/architecture.mjs', import.meta.url)),
    },
  ],
  ignorePatterns: ['src/routeTree.gen.ts', 'src/interfaces/i18n/generated/**'],
  overrides: [
    {
      files: ['src/**/*.{ts,tsx}'],
      rules: {
        'architecture/decision': 'error',
        'architecture/syntax': 'error',
        'architecture/probe-form': 'error',
      },
    },
    {
      files: [
        ...Object.keys(serverScopes).filter((file) => file.endsWith('.server.ts')),
        'src/interfaces/web/{notifications,provider}.server.ts',
        'src/interfaces/{line,telegram}/webhook/*.server.ts',
      ],
      rules: { 'architecture/wiring': 'error', 'architecture/service-access': 'error' },
    },
    {
      files: ['tests/oracles/**/*.{ts,tsx}'],
      rules: { 'vitest/no-disabled-tests': 'error', 'vitest/no-focused-tests': 'error' },
    },
  ],
}
