import { createFileRoute } from '@tanstack/react-router'
import { ProjectBoard } from '../features/workspace/project-board'

export const Route = createFileRoute('/users/$owner/projects/$number')({
  component: UserProjectPage,
})

function UserProjectPage() {
  const { owner, number } = Route.useParams()
  return <ProjectBoard owner={owner} number={number} />
}
