import oracles from '@tanstack/eslint-plugin-oracles'
import parser from '@typescript-eslint/parser'
import { contexts } from '../../architecture.config.mjs'

// Resolve the actual import binding, including renamed imports and shadowed names.
// A raw getter may only be used to invoke a method on a service immediately.
const serviceAccess = {
  meta: { type: 'problem', schema: [] },
  create(context) {
    return {
      ImportSpecifier(node) {
        if ((node.imported.name ?? node.imported.value) !== 'getServices') return
        const [binding] = context.sourceCode.getDeclaredVariables(node)
        for (const { identifier } of binding.references) {
          const call = identifier.parent
          const client = call.parent
          const method = client?.parent
          const invoke = method?.parent
          if (
            call.type === 'CallExpression' &&
            call.callee === identifier &&
            client?.type === 'MemberExpression' &&
            client.object === call &&
            !client.computed &&
            method?.type === 'MemberExpression' &&
            method.object === client &&
            !method.computed &&
            invoke?.type === 'CallExpression' &&
            invoke.callee === method
          )
            continue
          context.report({
            node: identifier,
            message:
              'Invoke a service operation directly. Do not capture the getter, container or client.',
          })
        }
      },
    }
  },
}
const staticModules = [
  {
    selector: 'ImportExpression:not([source.type="Literal"])',
    message: 'Select from explicit literal imports.',
  },
  {
    selector:
      'CallExpression[callee.name="require"], CallExpression[callee.object.type="MetaProperty"][callee.property.name=/^glob/]',
    message: 'Use explicit ESM imports for dependency checks.',
  },
]

// Reserve canRefundOrder for the policy that owns refund-order.
export function decisionOwnership(registry) {
  const owners = new Map()
  for (const [id, { decides }] of Object.entries(registry)) {
    for (const decision of decides) {
      const fn =
        'can' +
        decision
          .split('-')
          .map((part) => part[0].toUpperCase() + part.slice(1))
          .join('')
      owners.set(fn, { id, decision })
    }
  }
  return {
    meta: { type: 'problem', schema: [] },
    create(context) {
      if (!owners.size) return {}
      const path = context.filename.replaceAll('\\', '/')
      function check(node) {
        const owner = owners.get(node?.name)
        if (!owner) return
        const { id, decision } = owner
        if (
          path.includes('/src/modules/' + id + '/domain/') &&
          path.endsWith('/' + id + '-' + decision + '.policies.ts')
        )
          return
        context.report({
          node,
          message:
            node.name +
            ' belongs to ' +
            id +
            '/' +
            id +
            '-' +
            decision +
            '.policies.ts. Use the owner projection.',
        })
      }
      return {
        FunctionDeclaration(node) {
          check(node.id)
        },
        MethodDefinition(node) {
          check(node.key)
        },
        'VariableDeclarator[init.type=/FunctionExpression$/]'(node) {
          check(node.id)
        },
        'Property[value.type=/FunctionExpression$/]'(node) {
          check(node.key)
        },
      }
    },
  }
}

export default [
  {
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    plugins: { ownership: { rules: { decision: decisionOwnership(contexts) } } },
    rules: { 'ownership/decision': 'error', 'no-restricted-syntax': ['error', ...staticModules] },
  },

  { ignores: ['src/routeTree.gen.ts', 'src/interfaces/i18n/generated/**'] },
  { files: ['**/*.ts', '**/*.tsx'], languageOptions: { parser } },
  {
    files: [
      'src/interfaces/web/{provider,notifications,identity,session,governance,workspace}.server.ts',
      'src/interfaces/messaging/{bot,bot-account}.server.ts',
      'src/interfaces/{line,telegram}/webhook/*.server.ts',
    ],
    plugins: { architecture: { rules: { 'service-access': serviceAccess } } },

    rules: {
      'architecture/service-access': 'error',
      'no-restricted-syntax': [
        'error',
        ...staticModules,
        {
          selector: 'ImportNamespaceSpecifier, ImportExpression',
          message: 'Use named static imports in server wiring.',
        },
        {
          selector:
            'ExportAllDeclaration, ExportDefaultDeclaration, ExportNamedDeclaration:not([declaration.type="FunctionDeclaration"])',
          message:
            'Server wiring exposes named operation functions only. Do not forward imported services.',
        },
        {
          selector:
            'ReturnStatement > CallExpression[callee.name="getServices"], ReturnStatement > MemberExpression[object.callee.name="getServices"]',
          message: 'Keep raw services inside server wiring.',
        },
      ],
    },
  },
  oracles.configs.recommended,
  oracles.configs.production,
]
