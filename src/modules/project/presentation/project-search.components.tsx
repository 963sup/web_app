import { Group, row } from '@/interfaces/shadcn/result-group'
import type { OwnerProjectItem } from '../application/project-workspace.dtos'
import { Icon } from '@/interfaces/shadcn/icon'
import { Link } from '@tanstack/react-router'

export function ProjectResults({
  projects,
  owner,
}: {
  projects: ReadonlyArray<Pick<OwnerProjectItem, 'number' | 'title'>>
  owner: string
}) {
  return (
    <>
      {projects.length > 0 && (
        <Group title="個人專案">
          {projects.map((x) => (
            <Link
              key={x.number}
              className={row}
              to="/users/$owner/projects/$number"
              params={{ owner: owner, number: String(x.number) }}
            >
              <Icon name="folder" className="size-4 text-violet-500" />
              {x.title}
            </Link>
          ))}
        </Group>
      )}
    </>
  )
}
