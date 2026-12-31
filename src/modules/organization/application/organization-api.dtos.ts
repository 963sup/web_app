import { readTeamView } from './organization-workspace.dtos'
import { endpoint, list, shape, text } from '../../../shared/primitives/schema'

const stringList = list(text)
export const organizationApi = {
  team: { view: endpoint({ org: text, team: text }, readTeamView) },
  directorySearch: {
    '': endpoint(
      { search: text },
      shape({ people: stringList, teams: list(shape({ org: text, team: text })) }),
    ),
  },
}
