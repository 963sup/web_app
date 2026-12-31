import type { PublicProfile } from '../application/identity-workspace.dtos'
import { Avatar, AvatarFallback } from '@/interfaces/shadcn/avatar'
import { userInitials } from '@/interfaces/shadcn/format'
import { isUuid } from '../../../shared/primitives/values'

export function UserHeading({
  data,
  displaySlug,
}: {
  data: { handle: string; profile?: PublicProfile }
  displaySlug: string
}) {
  return (
    <div className="flex min-w-0 items-center gap-4">
      <Avatar className="size-14">
        <AvatarFallback className="text-base font-semibold">
          {data.profile?.avatar || userInitials(data.profile?.displayName || data.handle, '我')}
        </AvatarFallback>
      </Avatar>
      <div className="grid min-w-0 gap-0.5">
        <h1 className="truncate text-2xl font-semibold tracking-tight">
          {data.profile?.displayName || (isUuid(data.handle) ? displaySlug : '@' + data.handle)}
        </h1>
        {data.profile?.displayName && !isUuid(data.handle) && (
          <p className="text-xs text-muted-foreground tabular-nums">@{data.handle}</p>
        )}
      </div>
    </div>
  )
}
