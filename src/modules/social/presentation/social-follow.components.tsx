import { Avatar, AvatarFallback } from '@/interfaces/shadcn/avatar'
import { Button } from '@/interfaces/shadcn/button'
import { Icon } from '@/interfaces/shadcn/icon'
import { Separator } from '@/interfaces/shadcn/separator'
import { Link } from '@tanstack/react-router'
import type { SocialListItemDto } from '../application/social-follow.dtos'

const isUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)

function displayHandle(handle: string): string {
  return isUuid(handle) ? '使用者' : '@' + handle
}

function avatarInitials(handle: string): string {
  return isUuid(handle) ? '用' : handle.slice(0, 2).toUpperCase()
}

export function SocialStatsRow({
  owner,
  followerCount,
  followingCount,
}: {
  owner: string
  followerCount?: number
  followingCount?: number
}) {
  if (followerCount === undefined || followingCount === undefined) return null
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground tabular-nums">
      <Icon name="users" className="size-4 shrink-0" />
      <Link
        to="/$owner"
        params={{ owner }}
        search={{ section: 'followers' }}
        className="hover:text-foreground hover:underline"
      >
        <span className="font-semibold text-foreground">{followerCount}</span> 粉絲
      </Link>
      <span aria-hidden="true">·</span>
      <Link
        to="/$owner"
        params={{ owner }}
        search={{ section: 'following' }}
        className="hover:text-foreground hover:underline"
      >
        <span className="font-semibold text-foreground">{followingCount}</span> 追蹤中
      </Link>
    </div>
  )
}

export function SocialFollowButton({
  isFollowing,
  busy = false,
  onToggle,
}: {
  isFollowing: boolean
  busy?: boolean
  onToggle: () => void
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant={isFollowing ? 'outline' : 'default'}
      disabled={busy}
      onClick={onToggle}
      className="min-w-20 shrink-0"
    >
      {isFollowing ? '追蹤中' : '追蹤'}
    </Button>
  )
}

export function SocialFollowList({
  kind,
  items,
  busyTarget,
  onToggleFollow,
}: {
  kind: 'followers' | 'following'
  items: ReadonlyArray<SocialListItemDto>
  busyTarget?: string | null
  onToggleFollow: (targetHandle: string, nextFollow: boolean) => void
}) {
  if (items.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        {kind === 'followers' ? '目前尚無粉絲。' : '目前尚未追蹤任何使用者。'}
      </p>
    )
  }

  return (
    <section
      aria-label={kind === 'followers' ? '粉絲清單' : '追蹤中清單'}
      className="-mx-4 border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border"
    >
      {items.map((item, idx) => (
        <div key={item.accountId}>
          {idx > 0 && <Separator className="ml-16" />}
          <div className="flex min-h-14 items-center justify-between gap-3 px-4 py-2.5">
            <Link
              to="/$owner"
              params={{ owner: item.handle }}
              className="flex min-w-0 flex-1 items-center gap-3 hover:opacity-85"
            >
              <Avatar className="size-10 shrink-0">
                <AvatarFallback className="text-xs font-semibold">
                  {avatarInitials(item.handle)}
                </AvatarFallback>
              </Avatar>
              <span className="truncate text-sm font-medium text-foreground">
                {displayHandle(item.handle)}
              </span>
            </Link>
            {!item.isSelf && (
              <SocialFollowButton
                isFollowing={item.isFollowing}
                busy={busyTarget === item.handle}
                onToggle={() => onToggleFollow(item.handle, !item.isFollowing)}
              />
            )}
          </div>
        </div>
      ))}
    </section>
  )
}
