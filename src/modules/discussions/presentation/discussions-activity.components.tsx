import { row } from '@/interfaces/shadcn/result-group'
import { Link } from '@tanstack/react-router'
import { formatRelativeAge } from '@/interfaces/shadcn/format'

export function DiscussionActivity({
  item,
}: {
  item: { owner: string; name: string; number: number; title: string; createdAt: number }
}) {
  return (
    <>
      <Link
        className={row}
        to="/$owner/$repo/discussions/$number"
        params={{ owner: item.owner, repo: item.name, number: String(item.number) }}
      >
        <span className="min-w-0">
          <span className="block text-xs text-muted-foreground">
            {item.owner}/{item.name} · 新討論 · {formatRelativeAge(item.createdAt)}
          </span>
          {item.title}
        </span>
      </Link>
    </>
  )
}
