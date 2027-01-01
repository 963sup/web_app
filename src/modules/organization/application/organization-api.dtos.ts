import { endpoint, list, shape, text } from '../../../shared/primitives/schema'

const stringList = list(text)
export const organizationApi = {
  directorySearch: {
    '': endpoint(
      { search: text },
      shape({ people: stringList, teams: list(shape({ org: text, team: text })) }),
    ),
  },
}
