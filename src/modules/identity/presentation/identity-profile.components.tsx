import { Avatar, AvatarFallback } from '@/interfaces/shadcn/avatar'
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/interfaces/shadcn/item'
import { Separator } from '@/interfaces/shadcn/separator'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'

export function IdentityProfile({
  handle,
  providers,
  children,
}: {
  handle: string | null
  providers: Array<string>
  children?: ReactNode
}) {
  return (
    <div className="grid gap-5">
      <h1 className="text-2xl font-semibold tracking-tight">我的</h1>
      <Item variant="muted" className="min-h-20">
        <Avatar className="size-12">
          <AvatarFallback>{handle?.slice(0, 2).toUpperCase() ?? '我'}</AvatarFallback>
        </Avatar>
        <ItemContent>
          <ItemTitle>{handle ? '@' + handle : '我的帳號'}</ItemTitle>
          <ItemDescription>個人工作區</ItemDescription>
          {providers.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
              {providers.map((provider, i) => (
                <span key={provider} className="inline-flex items-center gap-2">
                  {i > 0 && <span aria-hidden="true">·</span>}
                  <span>{provider === 'firebase' ? 'Google' : provider.toUpperCase()} 已綁定</span>
                </span>
              ))}
            </div>
          )}
        </ItemContent>
      </Item>
      <ItemGroup className="gap-1">
        <Item render={<Link to="/profile/security" />} className="min-h-12">
          <ItemContent>
            <ItemTitle>帳號與安全性</ItemTitle>
            <ItemDescription>登入方式、裝置與登出</ItemDescription>
          </ItemContent>
          <span aria-hidden="true">›</span>
        </Item>
        <Separator />
        <Item render={<Link to="/notifications" />} className="min-h-12">
          <ItemContent>
            <ItemTitle>通知設定</ItemTitle>
          </ItemContent>
          <span aria-hidden="true">›</span>
        </Item>
        <Separator />
        <Item render={<Link to="/" />} className="min-h-12">
          <ItemContent>
            <ItemTitle>我的工作區</ItemTitle>
            <ItemDescription>組織、企業與儲存庫</ItemDescription>
          </ItemContent>
          <span aria-hidden="true">›</span>
        </Item>
      </ItemGroup>
      {children}
    </div>
  )
}
