import { Avatar, AvatarFallback } from '@/interfaces/shadcn/avatar'
import { Button } from '@/interfaces/shadcn/button'
import { Card, CardDescription, CardHeader, CardTitle } from '@/interfaces/shadcn/card'
import { Icon, IconTile } from '@/interfaces/shadcn/icon'
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/interfaces/shadcn/item'
import { Separator } from '@/interfaces/shadcn/separator'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/interfaces/shadcn/sheet'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import type { ReactNode } from 'react'

type ProfileOrg = { org: string; role: string }
type ProfileRepo = { owner: string; name: string; permission: string }

export function IdentityProfile({
  selfSlug,
  handle,
  providers,
  organizations = [],
  enterprises = [],
  personalRepos = [],
  personalProjectCount,
  personalRepoCount,
  organizationCount,
  enterpriseCount,
  headerMeta,
  children,
}: {
  selfSlug: string
  handle: string | null
  providers: Array<string>
  organizations?: Array<ProfileOrg>
  enterprises?: Array<string>
  personalRepos?: Array<ProfileRepo>
  personalProjectCount?: number
  personalRepoCount?: number
  organizationCount?: number
  enterpriseCount?: number
  headerMeta?: ReactNode
  children?: ReactNode
}) {
  const [sheetOpen, setSheetOpen] = useState(false)
  const avatarText = handle ? handle.slice(0, 2).toUpperCase() : '我'
  const spacePath = handle ? '/' + handle : '尚未設定個人代號'

  return (
    <div className="grid gap-5">
      <header className="flex min-h-11 items-center justify-between gap-2">
        <Button
          variant="ghost"
          size="icon"
          nativeButton={false}
          role="link"
          aria-label="返回工作區"
          className="size-11"
          render={<Link to="/" />}
        >
          <Icon name="arrow-left" className="size-5" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          nativeButton={false}
          role="link"
          aria-label="安全性設定"
          className="size-11 text-muted-foreground hover:text-foreground"
          render={<Link to="/profile/security" />}
        >
          <Icon name="settings" className="size-5" />
        </Button>
      </header>

      <div className="flex items-center gap-4 px-1">
        <Avatar className="size-16">
          <AvatarFallback className="text-lg font-semibold">{avatarText}</AvatarFallback>
        </Avatar>
        <div className="grid min-w-0 gap-1">
          <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
            <SheetTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  className="h-auto w-fit gap-1.5 px-0 py-0.5 text-left text-xl font-semibold tracking-tight text-foreground hover:bg-transparent hover:opacity-80"
                />
              }
            >
              <span>{handle ? '@' + handle : '我的帳號'}</span>
              <Icon name="chevron-down" className="size-4 text-muted-foreground" />
            </SheetTrigger>
            <SheetContent side="bottom">
              <SheetHeader>
                <SheetTitle>切換空間</SheetTitle>
                <SheetDescription>快速切換個人、組織或企業空間</SheetDescription>
              </SheetHeader>
              <div className="grid gap-1 overflow-y-auto px-4 pb-4">
                <Item
                  size="sm"
                  render={
                    <Link
                      to="/$owner"
                      params={{ owner: selfSlug }}
                      onClick={() => setSheetOpen(false)}
                    />
                  }
                >
                  <Avatar className="size-9">
                    <AvatarFallback>{avatarText}</AvatarFallback>
                  </Avatar>
                  <ItemContent>
                    <ItemTitle>{handle ? '@' + handle : '我的帳號'}</ItemTitle>
                    <ItemDescription>個人空間</ItemDescription>
                  </ItemContent>
                  <Icon name="check" className="size-4 text-primary" />
                </Item>

                {organizations.length > 0 && <Separator className="my-1" />}
                {organizations.map((o) => (
                  <Item
                    key={o.org}
                    size="sm"
                    render={
                      <Link
                        to="/$owner"
                        params={{ owner: o.org }}
                        onClick={() => setSheetOpen(false)}
                      />
                    }
                  >
                    <IconTile name="building" tone="amber" />
                    <ItemContent>
                      <ItemTitle>/{o.org}</ItemTitle>
                      <ItemDescription>
                        組織 · {o.role === 'owner' ? '擁有者' : '成員'}
                      </ItemDescription>
                    </ItemContent>
                    <Icon name="chevron-right" className="text-muted-foreground" />
                  </Item>
                ))}

                {enterprises.length > 0 && <Separator className="my-1" />}
                {enterprises.map((ent) => (
                  <Item
                    key={ent}
                    size="sm"
                    render={
                      <Link
                        to="/enterprises/$enterprise"
                        params={{ enterprise: ent }}
                        onClick={() => setSheetOpen(false)}
                      />
                    }
                  >
                    <IconTile name="globe" tone="blue" />
                    <ItemContent>
                      <ItemTitle>/enterprises/{ent}</ItemTitle>
                      <ItemDescription>企業空間</ItemDescription>
                    </ItemContent>
                    <Icon name="chevron-right" className="text-muted-foreground" />
                  </Item>
                ))}

                <Separator className="my-1" />
                <Item
                  size="sm"
                  render={<Link to="/profile/security" onClick={() => setSheetOpen(false)} />}
                >
                  <Icon name="plus" className="mx-2 size-4 text-muted-foreground" />
                  <ItemContent>
                    <ItemTitle>登入安全性</ItemTitle>
                  </ItemContent>
                </Item>
              </div>
            </SheetContent>
          </Sheet>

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
            <p className="text-xs text-muted-foreground">{spacePath}</p>
          )}
        </div>
      </div>

      {headerMeta}

      {personalRepos.length > 0 && (
        <section aria-label="個人儲存庫精選" className="grid gap-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">個人儲存庫</h2>
            <Link
              to="/$owner"
              params={{ owner: selfSlug }}
              search={{ section: 'repos' }}
              className="text-xs text-muted-foreground hover:text-foreground hover:underline"
            >
              全部 →
            </Link>
          </div>
          <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
            {personalRepos.map((repo) => (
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
                    <CardDescription className="truncate">{repo.owner}</CardDescription>
                    <CardTitle className="truncate">{repo.name}</CardTitle>
                    <CardDescription>
                      {repo.permission === 'admin'
                        ? '管理'
                        : repo.permission === 'write'
                          ? '寫入'
                          : '讀取'}
                    </CardDescription>
                  </CardHeader>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="-mx-4 border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
        <ItemGroup className="gap-0">
          <Item
            render={
              <Link to="/$owner" params={{ owner: selfSlug }} search={{ section: 'repos' }} />
            }
            className="min-h-14 rounded-none px-4"
          >
            <IconTile name="book" tone="zinc" />
            <ItemContent>
              <ItemTitle>個人儲存庫</ItemTitle>
              <ItemDescription>{spacePath}</ItemDescription>
            </ItemContent>
            {personalRepoCount !== undefined && (
              <span className="text-xs text-muted-foreground tabular-nums">
                {personalRepoCount}
              </span>
            )}
            <Icon name="chevron-right" className="text-muted-foreground/70" />
          </Item>
          <Separator className="ml-16" />
          <Item
            render={
              <Link to="/$owner" params={{ owner: selfSlug }} search={{ section: 'projects' }} />
            }
            className="min-h-14 rounded-none px-4"
          >
            <IconTile name="folder" tone="slate" />
            <ItemContent>
              <ItemTitle>個人專案</ItemTitle>
              <ItemDescription>{spacePath}</ItemDescription>
            </ItemContent>
            {personalProjectCount !== undefined && (
              <span className="text-xs text-muted-foreground tabular-nums">
                {personalProjectCount}
              </span>
            )}
            <Icon name="chevron-right" className="text-muted-foreground/70" />
          </Item>
          <Separator className="ml-16" />
          <Item render={<Link to="/organizations" />} className="min-h-14 rounded-none px-4">
            <IconTile name="building" tone="amber" />
            <ItemContent>
              <ItemTitle>組織</ItemTitle>
              <ItemDescription>組織列表</ItemDescription>
            </ItemContent>
            {organizationCount !== undefined && (
              <span className="text-xs text-muted-foreground tabular-nums">
                {organizationCount}
              </span>
            )}
            <Icon name="chevron-right" className="text-muted-foreground/70" />
          </Item>
          <Separator className="ml-16" />
          <Item render={<Link to="/enterprises" />} className="min-h-14 rounded-none px-4">
            <IconTile name="globe" tone="blue" />
            <ItemContent>
              <ItemTitle>企業</ItemTitle>
              <ItemDescription>企業列表</ItemDescription>
            </ItemContent>
            {enterpriseCount !== undefined && (
              <span className="text-xs text-muted-foreground tabular-nums">{enterpriseCount}</span>
            )}
            <Icon name="chevron-right" className="text-muted-foreground/70" />
          </Item>
          <Separator className="ml-16" />
          <Item render={<Link to="/profile/security" />} className="min-h-14 rounded-none px-4">
            <IconTile name="settings" tone="blue" />
            <ItemContent>
              <ItemTitle>帳號安全</ItemTitle>
              <ItemDescription>登入方式、裝置、登出</ItemDescription>
            </ItemContent>
            <Icon name="chevron-right" className="text-muted-foreground/70" />
          </Item>
          <Separator className="ml-16" />
          <Item render={<Link to="/notifications" />} className="min-h-14 rounded-none px-4">
            <IconTile name="bell" tone="violet" />
            <ItemContent>
              <ItemTitle>通知設定</ItemTitle>
            </ItemContent>
            <Icon name="chevron-right" className="text-muted-foreground/70" />
          </Item>
        </ItemGroup>
      </div>

      {children}
    </div>
  )
}
