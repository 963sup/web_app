import oracles from '@tanstack/eslint-plugin-oracles'
import parser from '@typescript-eslint/parser'

export default [
  { ignores: ['src/routeTree.gen.ts', 'src/interfaces/app/i18n/generated/**'] },
  { files: ['**/*.ts', '**/*.tsx'], languageOptions: { parser } },
  {
    files: ['src/composition/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'ExportAllDeclaration, ExportDefaultDeclaration, ExportNamedDeclaration:not([declaration.type="FunctionDeclaration"])',
          message:
            'Composition exposes named operation functions only. Do not forward imported services.',
        },
        {
          selector:
            'ReturnStatement > CallExpression[callee.name="getServices"], ReturnStatement > MemberExpression[object.callee.name="getServices"]',
          message: 'Keep raw services inside composition.',
        },
      ],
    },
  },
  oracles.configs.recommended,
  oracles.configs.production,
]
