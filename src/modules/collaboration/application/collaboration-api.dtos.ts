import {
  readRepoDetailView,
  readRepoLinkItem,
  readWeeklyRepo,
} from './collaboration-workspace.dtos'
import { endpoint, flag, list, shape, text } from '../../../shared/primitives/schema'

const repo = { owner: text, repo: text }
export const collaborationApi = {
  repo: { '': endpoint(repo, readRepoDetailView) },
  star: { '': endpoint({ ...repo, active: flag }, shape({ starred: flag })) },
  stars: { '': endpoint({}, list(readRepoLinkItem)) },
  weeklyTrending: { '': endpoint({}, shape({ items: list(readWeeklyRepo) })) },
  recommendedRepos: {
    '': endpoint({}, shape({ items: list(shape({ owner: text, name: text })) })),
  },
}
