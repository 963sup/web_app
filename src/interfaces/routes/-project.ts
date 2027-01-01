import { callWorkspace } from '../web/workspace-api'
import { useWorkspace } from './-workspace'

export function useProject(owner: string, number: string) {
  const project = useWorkspace('project:' + owner + ':' + number, () =>
    callWorkspace({ op: 'project', owner, action: 'view', number }),
  )
  const home = useWorkspace('owner:' + owner, () => callWorkspace({ op: 'owner', owner }))
  return {
    ...project,
    crumbs: [{ label: owner, to: '/' + owner }, { label: '專案' }],
    repositories: (home.data?.repos ?? []).map(({ name }) => ({ owner, name })),
    loadIssues: async (issueOwner: string, repo: string) =>
      (await callWorkspace({ op: 'issue', owner: issueOwner, repo, action: 'list' })).items,
  }
}
