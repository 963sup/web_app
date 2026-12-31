import type { Requests } from '../../../shared/primitives/schema'
import type { achievementsApi } from '../application/achievements-api.dtos'
import type { UserDirectoryPort } from '../../identity/ports/identity-directory.ports'
import { listAccountAchievements } from '../application/achievements-grant.queries'

type AchievementsWorkspaceInput = Requests<typeof achievementsApi>

export async function handleAchievementsWorkspace(
  deps: {
    achievements: Parameters<typeof listAccountAchievements>[0]
    directory: UserDirectoryPort
  },
  input: AchievementsWorkspaceInput,
) {
  return listAccountAchievements(deps.achievements, deps.directory, input.target)
}
