import type { UserDirectoryPort } from '../../identity/ports/identity-directory.ports'
import { follow } from '../application/social-follow.commands'

export type SocialWorkspaceInput = {
  op: 'social'
  action?: string
  target?: string
  owner?: string
}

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
      target: input.target ?? input.owner,
    },
    now,
  )
}
