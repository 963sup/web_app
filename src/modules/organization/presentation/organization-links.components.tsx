import { Icon, IconTile } from '@/interfaces/shadcn/icon'
import { Item, ItemContent, ItemDescription, ItemTitle } from '@/interfaces/shadcn/item'
import { Separator } from '@/interfaces/shadcn/separator'
import { Link } from '@tanstack/react-router'

export function OrganizationLinks({
  organizations,
}: {
  organizations: ReadonlyArray<{ org: string; role: string }>
}) {
  return (
    <>
      {organizations.map((o, idx) => (
        <div key={o.org}>
          {idx > 0 && <Separator inset />}
          <Item
            size="sm"
            className="min-h-14 rounded-none px-4"
            render={<Link to="/$owner" params={{ owner: o.org }} />}
          >
            <IconTile name="building" tone="amber" />
            <ItemContent>
              <ItemTitle>{o.org}</ItemTitle>
              <ItemDescription>{o.role === 'owner' ? '擁有者' : '成員'}</ItemDescription>
            </ItemContent>
            <Icon name="chevron-right" className="text-muted-foreground/70" />
          </Item>
        </div>
      ))}
    </>
  )
}
export function OrganizationHeading({
  data,
}: {
  data: { org: string; name: string; role: string }
}) {
  return (
    <div className="flex min-w-0 items-center gap-4">
      <IconTile name="building" tone="amber" className="size-14 rounded-2xl [&>svg]:size-7" />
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
