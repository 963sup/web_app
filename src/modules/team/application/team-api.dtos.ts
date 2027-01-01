import type { Value } from '../../../shared/primitives/schema'
import {
  either,
  endpoint,
  flag,
  list,
  nil,
  one,
  shape,
  text,
} from '../../../shared/primitives/schema'

const readTeamView = shape({
  canDelete: flag,
  canManage: flag,
  candidates: list(shape({ userId: text, label: text })),
  roster: list(
    shape({
      canDrop: flag,
      roleAction: either(nil, one('promote', 'demote')),
      team: text,
      userId: text,
      label: text,
      role: one('member', 'maintainer'),
    }),
  ),
})

export type TeamView = Value<typeof readTeamView>
export type OwnerTeamItem = {
  team: string
  code?: string | undefined
  name?: string | undefined
  parent: string
  role: string | null
  owner: boolean
}
export const teamApi = { team: { view: endpoint({ org: text, team: text }, readTeamView) } }
