import { Link } from '@tanstack/react-router'

export type EnterpriseDetailView = {
  name: string
  admin: boolean
  links: Array<{ org: string; active: boolean; id: string | null }>
  teams: Array<string>
}

export function EnterpriseDetail({ data }: { data: EnterpriseDetailView }) {
  return (
    <>
      <header className="grid gap-1 border-b border-border pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">{data.name}</h1>
        <p className="text-xs text-muted-foreground">
          {data.admin ? '企業擁有者' : '企業成員'} · {data.links.length} 個關聯組織 ·{' '}
          {data.teams.length} 個企業團隊
        </p>
      </header>
      <section className="grid gap-3 rounded-xl border border-border bg-card p-4">
        <h2 className="text-base font-semibold">所屬組織</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {data.links.map((l) => (
            <Link
              key={l.org}
              to="/$owner"
              params={{ owner: l.org }}
              className="flex min-h-11 items-center justify-between gap-2 rounded-lg border border-border bg-background px-3.5 py-2 text-sm text-foreground transition-colors hover:bg-muted/60"
            >
              <span className="font-medium">
                /{l.org}
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  {l.active ? '已加入' : '待核准'}
                </span>
              </span>
              <span className="text-xs text-muted-foreground">前往空間 →</span>
            </Link>
          ))}
          {!data.links.length && <p className="text-sm text-muted-foreground">尚無關聯組織。</p>}
        </div>
      </section>
      <section className="grid gap-3 rounded-xl border border-border bg-card p-4">
        <h2 className="text-base font-semibold">企業團隊</h2>
        <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
          {data.teams.map((t) => (
            <span key={t} className="font-medium text-foreground">
              {t}
            </span>
          ))}
          {!data.teams.length && <p className="text-sm text-muted-foreground">尚無企業團隊。</p>}
        </div>
      </section>
    </>
  )
}
