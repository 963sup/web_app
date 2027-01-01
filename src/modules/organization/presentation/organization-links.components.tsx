import { Icon } from '@/interfaces/shadcn/icon'

export function OrganizationHeading({
  data,
}: {
  data: { org: string; name: string; role: string }
}) {
  return (
    <div className="flex min-w-0 items-center gap-4">
      <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
        <Icon name="building" className="size-6" />
      </span>
      <div className="grid min-w-0 gap-0.5">
        <h1 className="truncate text-2xl font-semibold tracking-tight">{data.name}</h1>
        <p className="text-xs text-muted-foreground tabular-nums">
          {(data.name.toLowerCase() === data.org.toLowerCase() ? '' : data.org + ' · ') +
            (data.role === 'owner' ? '擁有者' : '成員')}
        </p>
      </div>
    </div>
  )
}
