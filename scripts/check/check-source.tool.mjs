/** Report authored transport syntax. The contract check handles methods and structured paths. */
function strings(pattern, message) {
  return {
    meta: { type: 'problem', schema: [], messages: { violation: message } },
    create(context) {
      const inspect = (node, text) => {
        if (typeof text === 'string' && pattern.test(text))
          context.report({ node, messageId: 'violation' })
      }
      return {
        Literal(node) {
          inspect(node, node.value)
        },
        TemplateLiteral(node) {
          inspect(node, node.quasis.map((part) => part.value.cooked).join('$param'))
        },
      }
    },
  }
}
export default {
  meta: { name: 'source' },
  rules: {
    'stable-identity': {
      meta: { type: 'problem', schema: [] },
      create(context) {
        function member(node) {
          if (node.type === 'ChainExpression') return member(node.expression)
          if (node.type === 'MemberExpression')
            return node.computed ? node.property.value : node.property.name
        }
        return {
          LogicalExpression(node) {
            if (node.operator !== '??' && node.operator !== '||') return
            const left = member(node.left)
            if (left === 'incarnation' && member(node.right) === 'id')
              context.report({
                node,
                message: 'Require the current team incarnation instead of falling back to an ID.',
              })
            if (left === 'ownerGeneration' && node.right.value === 0)
              context.report({ node, message: 'Require the observed ownership generation.' })
          },
          Identifier(node) {
            if (/^(?:legacy|backfill)(?:[A-Z_]|$)/.test(node.name))
              context.report({ node, message: 'Remove obsolete compatibility paths.' })
          },
        }
      },
    },
    'manual-url': strings(
      /^\/api(?:\/|$)/,
      'Build client requests from a typed contract or client entry.',
    ),
    'action-path': strings(
      /^\/api\/.*\/(?:manage|create|read|update|delete|list|change|set|retry)(?:-|\/|$)/,
      'Use an HTTP method and resource path for this operation.',
    ),
    'identity-path': strings(
      /^\/api\/.*(?:\$(?:ownerId|repositoryId)\b|\/~)/,
      'Use the public owner and repository name.',
    ),
    'id-fallback': {
      meta: { type: 'problem', schema: [] },
      create(context) {
        return {
          CallExpression(node) {
            const c = node.callee
            if (
              c.type === 'MemberExpression' &&
              c.property.name === 'startsWith' &&
              node.arguments[0]?.value === '~'
            )
              context.report({ node, message: 'Reject internal ID selectors in HTTP addresses.' })
          },
        }
      },
    },
  },
}
