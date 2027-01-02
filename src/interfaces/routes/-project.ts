import type { BoardCommand } from '../web/workspace-contract'
import { callWorkspace } from '../web/workspace-api'
import { useWorkspace } from './-workspace'

export function useProject(owner: string, number: string) {
  const { reload, ...project } = useWorkspace('project:' + owner + ':' + number, () =>
    callWorkspace({ op: 'project', owner, action: 'view', number }),
  )
  const home = useWorkspace('owner:' + owner, () => callWorkspace({ op: 'owner', owner }))
  return {
    ...project,
    async onMutate(payload: BoardCommand) {
      await callWorkspace({ op: 'project', owner, number, ...payload })
      reload()
    },
    crumbs: [{ label: owner, to: '/' + owner }, { label: '專案' }],
    repositories: (home.data?.repos ?? []).map(({ name }) => ({ owner, name })),
    loadIssues: async (issueOwner: string, repo: string) =>
      (await callWorkspace({ op: 'issue', owner: issueOwner, repo, action: 'list' })).items,
  }
}
