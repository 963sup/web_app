export type Team = {
  team: string
  parent: string
  staffing?: { code: string; name: string; revision: number }
}
export type Assignment = { team: string; userId: string; role: 'member' | 'maintainer' }
