import { tanstackConfig } from '@tanstack/oxlint-config'
import { defineConfig } from 'oxlint'

export default defineConfig({
  ...tanstackConfig,
  plugins: [...(tanstackConfig.plugins ?? []), 'oxc'],
  categories: { ...tanstackConfig.categories, correctness: 'warn' },
  options: { ...tanstackConfig.options, typeAware: true },
  overrides: [
    ...(tanstackConfig.overrides ?? []),
    {
      files: [
        'src/interfaces/**/*.{ts,tsx,mts,cts}',
        'src/contexts/*/{domain,application,contracts,ports}/**/*.{ts,tsx,mts,cts}',
        'src/shared/**/*.{ts,tsx,mts,cts}',
      ],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                regex:
                  '^(?:firebase(?:-admin)?|@firebase|@google-cloud|@line|grammy|@grammyjs|@tanstack/ai)(?:/|$)',
                message: 'Access external providers through adapters.',
              },
            ],
          },
        ],
      },
    },
  ],
})
