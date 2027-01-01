import type { OwnerProjectItem } from '../application/project-workspace.dtos'
import { ProjectLinks } from './project-list.components'
import { Link } from '@tanstack/react-router'

export function PersonalProjects({
  personalProjects,
  selfSlug,
}: {
  personalProjects: ReadonlyArray<Pick<OwnerProjectItem, 'number' | 'title' | 'closed'>>
  selfSlug: string
}) {
  return (
    <section className="grid gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">個人與組織專案於各所屬空間管理</p>
        <Link
          to="/$owner"
          params={{ owner: selfSlug }}
          search={{ section: 'projects' }}
          className="shrink-0 text-xs font-medium whitespace-nowrap text-primary hover:underline"
        >
          管理個人專案 →
        </Link>
      </div>
      <ProjectLinks projects={personalProjects} owner={selfSlug} />
    </section>
  )
}
