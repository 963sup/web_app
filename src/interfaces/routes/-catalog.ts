import type { CatalogCommand } from '../web/workspace-contract'
import { callWorkspace } from '../web/workspace-api'
import { useInvalidateWorkspace, useWorkspace } from './-workspace'

export function useCatalog(owner: string, repo: string, op: 'issue' | 'milestone') {
  const invalidate = useInvalidateWorkspace()
  const result = useWorkspace(op + 's:' + owner + ':' + repo, () =>
    callWorkspace({ op, owner, repo, action: 'list' }),
  )
  async function save(payload: CatalogCommand) {
    await callWorkspace({ owner, repo, ...payload })
    invalidate()
  }
  return { ...result, save }
}
