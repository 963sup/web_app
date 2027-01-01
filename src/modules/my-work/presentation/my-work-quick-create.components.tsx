import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Button } from '@/interfaces/shadcn/button'
import { Icon } from '@/interfaces/shadcn/icon'
import { MenuRow, row } from '@/interfaces/shadcn/result-group'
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
        <div className="grid divide-y pb-4">
          <Link
            className={row}
            to="/"
            search={{ section: 'repository' }}
            onClick={() => setCreateOpen(false)}
          >
            <MenuRow icon="book" tone="zinc" label="建立個人儲存庫" hint="僅限私人存取" />
          </Link>

          <Link
            className={row}
            to="/organizations"
            search={{ create: true }}
            onClick={() => setCreateOpen(false)}
          >
            <MenuRow icon="building" tone="amber" label="建立組織" />
          </Link>

          <Link
            className={row}
            to="/enterprises"
            search={{ create: true }}
            onClick={() => setCreateOpen(false)}
          >
            <MenuRow icon="globe" tone="blue" label="建立企業" />
          </Link>
        </div>
      </SheetContent>
    </Sheet>
  )
}
