import type { UserDirectoryPort } from '../../identity/ports/identity-directory.ports'
import { listAccountAchievements } from '../application/achievements-grant.queries'

export type AchievementsWorkspaceInput = {
  op: 'achievements'
  owner?: string
  target?: string
}

export async function handleAchievementsWorkspace(
  deps: {
    achievements: Parameters<typeof listAccountAchievements>[0]
    directory: UserDirectoryPort
  },
  input: AchievementsWorkspaceInput,
) {
  return listAccountAchievements(deps.achievements, deps.directory, input.target ?? input.owner)
}
