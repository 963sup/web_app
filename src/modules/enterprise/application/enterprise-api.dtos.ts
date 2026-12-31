import { readEnterpriseDetailView, readEnterpriseRosterMember } from './enterprise-workspace.dtos'
import { endpoint, list, text } from '../../../shared/primitives/schema'

const stringList = list(text)
export const enterpriseApi = {
  enterprise: {
    mine: endpoint({}, stringList),
    details: endpoint({ enterprise: text }, readEnterpriseDetailView),
    roster: endpoint({ enterprise: text, team: text }, list(readEnterpriseRosterMember)),
  },
}
