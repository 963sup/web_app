const boundary = (name, path, target) => ({
  name,
  severity: 'error',
  from: { path },
  to: { path: target },
})
export default {
  forbidden: [
    { name: 'no-cycles', severity: 'error', from: {}, to: { circular: true } },
    {
      name: 'domain-isolation',
      severity: 'error',
      from: { path: '^src/contexts/([^/]+)/domain/' },
      to: { pathNot: '^src/(contexts/$1/domain/|shared/)' },
    },
    boundary(
      'context-contracts',
      '^src/contexts/([^/]+)/',
      '^src/contexts/(?!$1/)[^/]+/(?!contracts/)',
    ),
    boundary(
      'application-isolation',
      '^src/contexts/[^/]+/(application|ports|contracts)/',
      '^src/(interfaces|infrastructure|composition|contexts/[^/]+/adapters)/',
    ),
    boundary('no-inbound-coupling', '^src/contexts/', '^src/(interfaces|composition)/'),
    boundary(
      'infrastructure-isolation',
      '^src/infrastructure/',
      '^src/(contexts|interfaces|composition)/',
    ),
    boundary(
      'ui-isolation',
      '^src/interfaces/',
      '^src/(infrastructure|contexts/[^/]+/(?!contracts/))',
    ),
    boundary('server-only', '^src/interfaces/(?!.*[.]server[.])', '^src/composition/|[.]server[.]'),
    boundary('shared-isolation', '^src/shared/', '^src/(?!shared/)'),
  ],
  options: { doNotFollow: { path: 'node_modules' }, tsConfig: { fileName: 'tsconfig.json' } },
}
