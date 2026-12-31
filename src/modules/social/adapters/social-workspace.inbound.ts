import type { Requests } from '../../../shared/primitives/schema'
import type { socialApi } from '../application/social-api.dtos'
import type { UserDirectoryPort } from '../../identity/ports/identity-directory.ports'
import { follow } from '../application/social-follow.commands'

type SocialWorkspaceInput = Extract<Requests<typeof socialApi>, { op: 'social' }>

export async function handleSocialWorkspace(
  deps: {
    social: Parameters<typeof follow>[0]
    directory: UserDirectoryPort
  },
  actor: string,
  input: SocialWorkspaceInput,
  now: number,
) {
  return follow(
    deps.social,
    deps.directory,
    actor,
    {
      action: input.action,
      target: input.target,
    },
    now,
  )
}
