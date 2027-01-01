import { fileURLToPath } from 'node:url'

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
      files: ['src/interfaces/{web,messaging,line/webhook,telegram/webhook}/*.server.ts'],
      excludeFiles: [
        'src/interfaces/web/{entry,http}.server.ts',
        'src/interfaces/messaging/bot-command.server.ts',
      ],
      rules: { 'architecture/wiring': 'error', 'architecture/service-access': 'error' },
    },
    {
      files: ['tests/oracles/**/*.{ts,tsx}'],
      rules: { 'vitest/no-disabled-tests': 'error', 'vitest/no-focused-tests': 'error' },
    },
  ],
}
