import { tanstackConfig } from '@tanstack/oxlint-config'
import { defineConfig } from 'oxlint'

// Provider APIs belong behind Integrations and Context adapters; public contracts remain SDK-free.
const providerImports =
  '^(?:firebase(?:-admin)?|@firebase|@google-cloud|@line|grammy|@grammyjs|telegraf|node-telegram-bot-api|google-auth-library|@vercel/oidc|@tanstack/ai)(?:/|$)'
const frameworkImports =
  '^(?:react(?:-dom)?|@tanstack/(?:react-[^/]+|start-[^/]+|router-core))(?:/|$)'

const interfaceProviderBoundary = {
  regex: providerImports,
  message: 'Use a named operation or approved integration entry.',
}
const compositionQueries = {
  name: '@tanstack/react-query',
  message: 'Source Features own query and mutation execution; compose their public entries.',
}
const coreImportBoundary = {
  regex: '^[^.]',
  message: 'Keep Core independent of third-party dependencies.',
}

export default defineConfig({
  ...tanstackConfig,
  plugins: [...(tanstackConfig.plugins ?? []), 'oxc'],
  categories: { ...tanstackConfig.categories, correctness: 'warn' },
  options: { ...tanstackConfig.options, typeAware: true },
  jsPlugins: [
    ...(tanstackConfig.jsPlugins ?? []),
    { name: 'source', specifier: './scripts/check/check-source.tool.mjs' },
  ],
  overrides: [
    {
      files: ['src/**/*.{ts,tsx}', 'scripts/check/**/*.ts'],
      rules: {
        'id-denylist': ['error', 'compatibilityAliases', 'creationOnly', 'compatibleTeams'],
        'source/stable-identity': 'error',
      },
    },
    { files: ['src/interfaces/app/**/*.{ts,tsx}'], rules: { 'source/manual-url': 'error' } },
    {
      files: [
        'src/interfaces/routes/api/**/*.{ts,tsx}',
        'src/interfaces/webhooks/**/*.{ts,tsx}',
        'src/contexts/*/contracts/**/*.ts',
      ],
      rules: { 'source/action-path': 'error', 'source/identity-path': 'error' },
    },
    {
      files: ['src/contexts/*/adapters/inbound/http/**/*.ts'],
      rules: { 'source/id-fallback': 'error' },
    },

    ...(tanstackConfig.overrides ?? []),
    {
      files: [
        'src/contexts/*/domain/**/*.ts',
        'src/contexts/*/application/**/*.ts',
        'src/contexts/*/ports/**/*.ts',
        'src/contexts/*/contracts/**/*.ts',
      ],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                regex: providerImports,
                message: 'Use the owning Context port or published contract.',
              },
              {
                regex: frameworkImports,
                message: 'Keep presentation and framework types outside Context core.',
              },
            ],
          },
        ],
      },
    },
    {
      files: ['src/contexts/*/adapters/outbound/persistence/*/firestore/*.browser.ts'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                regex: providerImports.replace('firebase(?:-admin)?', 'firebase-admin'),
                message: 'Browser persistence adapters do not load server or other provider SDKs.',
              },
              {
                group: ['firebase', 'firebase/**', '!firebase/firestore'],
                message: 'Browser persistence adapters use only the Firebase Web Firestore SDK.',
              },
            ],
          },
        ],
      },
    },
    {
      files: ['src/interfaces/**/*.{ts,tsx,mts,cts}'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [interfaceProviderBoundary],
          },
        ],
      },
    },
    {
      files: ['src/interfaces/app/{pages,widgets}/**/*.{ts,tsx,mts,cts}'],
      rules: {
        'no-restricted-imports': [
          'error',
          { paths: [compositionQueries], patterns: [interfaceProviderBoundary] },
        ],
      },
    },
    {
      // Layouts own shared QueryClient composition, not source queries.
      files: ['src/interfaces/app/layouts/**/*.{ts,tsx,mts,cts}'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            paths: [
              { ...compositionQueries, allowImportNames: ['QueryClient', 'QueryClientProvider'] },
            ],
            patterns: [interfaceProviderBoundary],
          },
        ],
      },
    },
    {
      files: ['src/interfaces/app/workflows/**/*.{ts,tsx,mts,cts}'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            paths: [{ ...compositionQueries, allowImportNames: ['QueryClient', 'useQueryClient'] }],
            patterns: [interfaceProviderBoundary],
          },
        ],
      },
    },
    {
      files: ['src/bootstrap/**/*.{ts,tsx,mts,cts}'],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                regex: providerImports,
                message:
                  'Inject stateless clients through their named Integration or Adapter entries.',
              },
              {
                regex: '^(?:react(?:-dom)?|@tanstack/(?:react-query|react-router))(?:/|$)',
                message: 'Bootstrap wires server capabilities, not presentation.',
              },
            ],
          },
        ],
      },
    },
    {
      files: ['src/core/**/*.{ts,tsx,mts,cts}'],
      rules: {
        'no-restricted-imports': ['error', { patterns: [coreImportBoundary] }],
        'no-restricted-globals': [
          'error',
          {
            checkGlobalObject: true,
            globals: [
              'require',
              'fetch',
              'XMLHttpRequest',
              'WebSocket',
              'setTimeout',
              'setInterval',
              'process',
              'localStorage',
              'sessionStorage',
              'document',
              'window',
            ],
          },
        ],
        'no-restricted-properties': [
          'error',
          { object: 'Date', property: 'now', message: 'Supply evaluation time from the caller.' },
          { object: 'Math', property: 'random', message: 'Supply entropy from the caller.' },
          { object: 'crypto', property: 'randomUUID', message: 'Supply identity from the caller.' },
          {
            object: 'crypto',
            property: 'getRandomValues',
            message: 'Supply entropy from the caller.',
          },
        ],
      },
    },
  ],
})
