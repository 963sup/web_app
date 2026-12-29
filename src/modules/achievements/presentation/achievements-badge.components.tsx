import { Button } from '@/interfaces/shadcn/button'
import { Icon } from '@/interfaces/shadcn/icon'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/interfaces/shadcn/sheet'
import { useEffect, useState } from 'react'
import type { AchievementBadgeDto } from '../application/achievements-grant.dtos'

function formatUnlockedDate(ms: number): string {
  const date = new Date(ms)
  return `${date.getMonth() + 1}月${date.getDate()}日`
}

function badgePalette(tone: AchievementBadgeDto['tone']): string {
  return tone === 'amber'
    ? 'bg-gradient-to-br from-amber-300 via-amber-500 to-orange-700 text-white'
    : 'bg-gradient-to-br from-sky-300 via-blue-500 to-indigo-800 text-white'
}

export function AchievementBadgesStrip({
  owner,
  badges,
  initialSlug,
}: {
  owner: string
  badges: ReadonlyArray<AchievementBadgeDto>
  initialSlug?: string
}) {
  const [selectedSlug, setSelectedSlug] = useState<string | null>(initialSlug ?? null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (initialSlug && badges.some((badge) => badge.slug === initialSlug)) {
      setSelectedSlug(initialSlug)
    }
  }, [initialSlug, badges])

  if (badges.length === 0) return null

  const active = selectedSlug ? (badges.find((badge) => badge.slug === selectedSlug) ?? null) : null

  async function shareBadge(badge: AchievementBadgeDto) {
    const url = `${window.location.origin}/${encodeURIComponent(owner)}?achievement=${encodeURIComponent(badge.slug)}`
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: badge.title, text: `@${owner} 解鎖了 ${badge.title}`, url })
        return
      }
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // User cancelled share sheet or clipboard permission denied.
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5" aria-label="成就徽章">
        {badges.map((badge) => (
          <Button
            key={badge.slug}
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={badge.title}
            onClick={() => {
              setCopied(false)
              setSelectedSlug(badge.slug)
            }}
            className={`size-9 rounded-full border-2 border-background p-0 shadow-sm hover:opacity-90 ${badgePalette(badge.tone)}`}
          >
            <Icon name={badge.slug === 'quickdraw' ? 'zap' : 'award'} className="size-4" />
          </Button>
        ))}
      </div>

      <Sheet
        open={Boolean(active)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedSlug(null)
            setCopied(false)
          }
        }}
      >
        <SheetContent side="bottom" className="max-h-[85vh]">
          {active && (
            <div className="grid justify-items-center gap-5 px-6 pt-6 pb-8 text-center">
              <div
                className={`flex size-28 items-center justify-center rounded-full border-4 border-white/80 shadow-lg ${badgePalette(active.tone)}`}
              >
                <Icon name={active.slug === 'quickdraw' ? 'zap' : 'award'} className="size-12" />
              </div>

              <SheetHeader className="items-center gap-1 p-0 text-center">
                <SheetTitle className="text-2xl font-semibold tracking-tight">
                  {active.title}
                </SheetTitle>
                <SheetDescription>{active.subtitle}</SheetDescription>
              </SheetHeader>

              <div className="grid w-full max-w-xs gap-2.5 text-left text-sm">
                <div className="flex items-center gap-2 font-medium text-foreground">
                  <Icon name="award" className="size-4 text-muted-foreground" />
                  <span>解鎖於 {formatUnlockedDate(active.unlockedAt)}</span>
                </div>
                <ul className="grid gap-1.5 pl-6 text-muted-foreground">
                  {active.milestones.map((milestone) => (
                    <li
                      key={milestone.threshold}
                      className={`list-disc ${milestone.reached ? 'text-foreground' : 'opacity-55'}`}
                    >
                      {milestone.label}
                    </li>
                  ))}
                </ul>
              </div>

              <Button
                type="button"
                variant="outline"
                className="w-full max-w-xs gap-2"
                onClick={() => void shareBadge(active)}
              >
                <Icon name={copied ? 'check' : 'share-2'} className="size-4" />
                <span>{copied ? '已複製連結' : '分享'}</span>
              </Button>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </>
  )
}
