import type { OwnerProjectItem } from '../application/project-workspace.dtos'
import { Icon, IconTile } from '@/interfaces/shadcn/icon'
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/interfaces/shadcn/item'
import { Separator } from '@/interfaces/shadcn/separator'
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
      {personalProjects.length > 0 ? (
        <div className="-mx-4 border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
          <ItemGroup className="gap-0">
            {personalProjects.map((p, idx) => (
              <div key={p.number}>
                {idx > 0 && <Separator inset />}
                <Item
                  size="sm"
                  className="min-h-14 rounded-none px-4"
                  render={
                    <Link
                      to="/users/$owner/projects/$number"
                      params={{ owner: selfSlug, number: String(p.number) }}
                    />
                  }
                >
                  <IconTile name="folder" tone="slate" />
                  <ItemContent>
                    <ItemTitle>
                      #{p.number} {p.title}
                    </ItemTitle>
                    <ItemDescription>{p.closed ? '已關閉' : '進行中'}</ItemDescription>
                  </ItemContent>
                  <Icon name="chevron-right" className="text-muted-foreground/70" />
                </Item>
              </div>
            ))}
          </ItemGroup>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">尚無個人專案。</p>
      )}
    </section>
  )
}
