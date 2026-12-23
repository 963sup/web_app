import type { Assignment, Team } from './team.aggregate'

export type Teams = {
  all: () => Promise<Array<Team>>
  hasChildren: (team: string) => Promise<boolean>
  find: (team: string) => Promise<Team | undefined>
  save: (team: Team) => void
  deleteTeam: (team: string) => void
  direct: (team: string, user: string) => Promise<Assignment | undefined>
  assignments: (user: string) => Promise<Array<Assignment>>
  roster: (team: string, cursor: string) => Promise<Array<Assignment>>
  assign: (entry: Assignment) => void
  drop: (team: string, user: string) => void
}
