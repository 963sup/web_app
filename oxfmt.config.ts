import { tanstackConfig } from '@tanstack/oxfmt-config'
import { defineConfig } from 'oxfmt'

export default defineConfig({
  ...tanstackConfig,
  printWidth: 100,
  sortImports: false,
  ignorePatterns: [
    ...tanstackConfig.ignorePatterns.filter((pattern) => !pattern.endsWith('.md')),
    '**/AGENTS.md',
    'src/interfaces/shadcn/components/**',
    'src/interfaces/shadcn/hooks/**',
    'src/interfaces/shadcn/lib/**',
    'src/routeTree.gen.ts',
  ],
})
