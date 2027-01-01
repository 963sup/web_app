import type { PublicProfile } from '../application/identity-workspace.dtos'
import { Avatar, AvatarFallback } from '@/interfaces/shadcn/avatar'
import { Button } from '@/interfaces/shadcn/button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/interfaces/shadcn/card'
import { MenuRow, row } from '@/interfaces/shadcn/result-group'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/interfaces/shadcn/sheet'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import { PublicDetails, PublicEditor } from './identity-public.components'

type ProfileRepo = { owner: string; name: string; permission: string }

export function IdentityProfile({
  selfSlug,
  handle,
  providers,
  picker,
  personalRepos = [],
  personalProjectCount,
  personalRepoCount,
  organizationCount,
  enterpriseCount,
  headerMeta,
  profile,
  ready,
  onSave,
}: {
  selfSlug: string
  handle: string | null
  providers: Array<string>
  picker: ReactNode
  personalRepos?: Array<ProfileRepo>
  personalProjectCount?: number
  personalRepoCount?: number
  organizationCount?: number
  enterpriseCount?: number
  headerMeta?: ReactNode
  profile?: PublicProfile
  ready: boolean
  onSave: (profile: PublicProfile) => Promise<void>
}) {
  const avatarText =
    profile?.avatar ||
    profile?.displayName.slice(0, 2) ||
    (handle ? handle.slice(0, 2).toUpperCase() : '我')

  return (
    <div className="grid gap-5">
      <div className="flex items-center gap-4 px-1">
        <Avatar className="size-16">
          <AvatarFallback className="text-lg font-semibold">{avatarText}</AvatarFallback>
        </Avatar>
        <div className="grid min-w-0 gap-1">
          {profile?.displayName && <strong className="truncate">{profile.displayName}</strong>}
          {picker}
          {providers.length > 0 ? (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
              {providers.map((provider, i) => (
                <span key={provider} className="inline-flex items-center gap-2">
                  {i > 0 && <span aria-hidden="true">·</span>}
                  <span>{provider === 'firebase' ? 'Google' : provider.toUpperCase()} 已綁定</span>
                </span>
              ))}
            </div>
          ) : (
            !handle && <p className="text-xs text-muted-foreground">尚未設定個人代號</p>
          )}
        </div>
      </div>
      <PublicDetails profile={profile} />
      <Sheet>
        <SheetTrigger
          render={<Button disabled={!ready} variant="outline" className="min-h-11 w-full" />}
        >
          編輯個人檔案
        </SheetTrigger>
        <SheetContent side="bottom">
          <div className="mx-auto w-full max-w-lg overflow-y-auto">
            <SheetHeader>
              <SheetTitle>編輯個人檔案</SheetTitle>
              <SheetDescription>儲存後，其他使用者可在你的個人空間看到這些資料。</SheetDescription>
            </SheetHeader>
            <PublicEditor profile={profile} onSave={onSave} />
          </div>
        </SheetContent>
      </Sheet>
      {headerMeta}

      {personalRepos.length > 0 && (
        <section aria-label="儲存庫預覽" className="grid gap-2">
          <h2 className="text-sm font-semibold">儲存庫預覽</h2>
          <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
            {personalRepos.slice(0, 5).map((repo) => (
              <Link
                key={repo.owner + '/' + repo.name}
                to="/$owner/$repo"
                params={{ owner: repo.owner, repo: repo.name }}
                className="w-64 shrink-0 snap-start"
              >
                <Card
                  size="sm"
                  className="h-full border border-border/80 bg-card/70 transition-colors hover:bg-muted/50"
                >
                  <CardHeader>
                    <CardTitle className="truncate">{repo.name}</CardTitle>
                    <CardDescription>
                      {(
                        {
                          admin: '管理',
                          maintain: '維護',
                          write: '寫入',
                          moderate: '審核',
                          triage: '分類',
                          read: '讀取',
                        } as Record<string, string>
                      )[repo.permission] ?? repo.permission}
                    </CardDescription>
                  </CardHeader>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="divide-y rounded-xl border bg-card">
        <Link
          className={row}
          to="/$owner"
          params={{ owner: selfSlug }}
          search={{ section: 'repos' }}
        >
          <MenuRow icon="book" tone="zinc" label="個人儲存庫" count={personalRepoCount} />
        </Link>

        <Link
          className={row}
          to="/$owner"
          params={{ owner: selfSlug }}
          search={{ section: 'projects' }}
        >
          <MenuRow icon="folder" tone="slate" label="個人專案" count={personalProjectCount} />
        </Link>

        <Link className={row} to="/organizations">
          <MenuRow icon="building" tone="amber" label="組織" count={organizationCount} />
        </Link>

        <Link className={row} to="/enterprises">
          <MenuRow icon="globe" tone="blue" label="企業" count={enterpriseCount} />
        </Link>
      </div>
    </div>
  )
}
