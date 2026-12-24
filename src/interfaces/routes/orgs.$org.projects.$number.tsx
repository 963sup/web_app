import { createFileRoute } from '@tanstack/react-router'
import { ProjectBoard } from '../features/workspace/project-board'

export const Route = createFileRoute('/orgs/$org/projects/$number')({ component: OrgProjectPage })

function OrgProjectPage() {
  const { org, number } = Route.useParams()
  return <ProjectBoard owner={org} number={number} />
}
