import { tanstackConfig } from '@tanstack/oxlint-config'
import { defineConfig } from 'oxlint'
import { providerPattern } from './architecture.config.mjs'

export default defineConfig({
  ...tanstackConfig,
  plugins: [...(tanstackConfig.plugins ?? []), 'oxc'],
  categories: { ...tanstackConfig.categories, correctness: 'warn' },
  options: { ...tanstackConfig.options, typeAware: true },
  overrides: [
    { files: ['src/**/*.{ts,tsx}'], rules: { complexity: ['error', 45] } },
    ...(tanstackConfig.overrides ?? []),
    {
      files: [
        'src/interfaces/**/*.{ts,tsx,mts,cts}',
        'src/modules/*/{domain,ports,application,presentation}/**/*.{ts,tsx,mts,cts}',
        'src/platform/**/*.{ts,tsx,mts,cts}',
        'src/shared/**/*.{ts,tsx,mts,cts}',
      ],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                regex: providerPattern,
                message: 'Access external providers through adapters.',
              },
            ],
          },
        ],
      },
    },
  ],
})
