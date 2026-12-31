import { readAchievementListDto } from './achievements-grant.dtos'

import { endpoint, text } from '../../../shared/primitives/schema'

const target = { target: text }
export const achievementsApi = {
  achievements: { '': endpoint(target, readAchievementListDto) },
}
