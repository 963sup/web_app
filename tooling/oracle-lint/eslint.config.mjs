import oracles from '@tanstack/eslint-plugin-oracles'
import parser from '@typescript-eslint/parser'

export default [
  { ignores: ['src/routeTree.gen.ts', 'src/interfaces/app/i18n/generated/**'] },
  { files: ['**/*.ts', '**/*.tsx'], languageOptions: { parser } },
  oracles.configs.recommended,
  oracles.configs.production,
]
