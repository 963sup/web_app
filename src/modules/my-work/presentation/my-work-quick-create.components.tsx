import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Button } from '@/interfaces/shadcn/button'
import { Icon, IconTile } from '@/interfaces/shadcn/icon'
import { Item, ItemContent, ItemDescription, ItemTitle } from '@/interfaces/shadcn/item'
import { Separator } from '@/interfaces/shadcn/separator'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/interfaces/shadcn/sheet'

/** Bottom-sheet launcher for creating personal repositories, organizations, or enterprises. */
export function QuickCreate() {
  const [createOpen, setCreateOpen] = useState(false)
  return (
    <Sheet open={createOpen} onOpenChange={setCreateOpen}>
      <SheetTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="快速建立"
            className="size-11 text-muted-foreground hover:text-foreground"
          />
        }
      >
        <Icon name="plus" className="size-5" />
      </SheetTrigger>
      <SheetContent side="bottom">
        <SheetHeader>
          <SheetTitle>快速建立</SheetTitle>
          <SheetDescription>前往對應空間新增資源</SheetDescription>
        </SheetHeader>
        <div className="grid px-2 pb-4">
          <Item
            size="sm"
            className="min-h-13 rounded-none"
            render={
              <Link
                to="/"
                search={{ section: 'repository' }}
                onClick={() => setCreateOpen(false)}
              />
            }
          >
            <IconTile name="book" tone="zinc" />
            <ItemContent>
              <ItemTitle>建立個人儲存庫</ItemTitle>
              <ItemDescription>僅限私人存取</ItemDescription>
            </ItemContent>
            <Icon name="chevron-right" className="text-muted-foreground" />
          </Item>
          <Separator />
          <Item
            size="sm"
            className="min-h-13 rounded-none"
            render={
              <Link
                to="/organizations"
                search={{ create: true }}
                onClick={() => setCreateOpen(false)}
              />
            }
          >
            <IconTile name="building" tone="amber" />
            <ItemContent>
              <ItemTitle>建立組織</ItemTitle>
            </ItemContent>
            <Icon name="chevron-right" className="text-muted-foreground" />
          </Item>
          <Separator />
          <Item
            size="sm"
            className="min-h-13 rounded-none"
            render={
              <Link
                to="/enterprises"
                search={{ create: true }}
                onClick={() => setCreateOpen(false)}
              />
            }
          >
            <IconTile name="globe" tone="blue" />
            <ItemContent>
              <ItemTitle>建立企業</ItemTitle>
            </ItemContent>
            <Icon name="chevron-right" className="text-muted-foreground" />
          </Item>
        </div>
      </SheetContent>
    </Sheet>
  )
}
