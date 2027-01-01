import {
  ArrowLeft,
  Award,
  Bell,
  BookMarked,
  Building2,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronRight,
  CircleDot,
  Clock,
  FileText,
  FolderKanban,
  Globe,
  Home,
  Layers,
  ListChecks,
  Lock,
  MessageSquare,
  Network,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  Settings,
  Share2,
  SlidersHorizontal,
  User,
  Users,
  Wallet,
  Zap,
} from 'lucide-react'
import { cn } from './utils'

const icons = {
  'arrow-left': ArrowLeft,
  award: Award,
  bell: Bell,
  book: BookMarked,
  building: Building2,
  calendar: CalendarDays,
  leave: CalendarPlus,
  checklist: ListChecks,
  network: Network,
  check: Check,
  'chevron-down': ChevronDown,
  'chevron-right': ChevronRight,
  'circle-dot': CircleDot,
  clock: Clock,
  'file-text': FileText,
  folder: FolderKanban,
  globe: Globe,
  home: Home,
  layers: Layers,
  lock: Lock,
  'message-square': MessageSquare,
  plus: Plus,
  receipt: ReceiptText,
  'refresh-cw': RefreshCw,
  search: Search,
  settings: Settings,
  'share-2': Share2,
  sliders: SlidersHorizontal,
  user: User,
  users: Users,
  wallet: Wallet,
  zap: Zap,
} as const

export type IconName = keyof typeof icons

const tones = {
  amber: 'bg-amber-500/90 text-white dark:bg-amber-500',
  blue: 'bg-blue-500/90 text-white dark:bg-blue-500',
  emerald: 'bg-emerald-500/90 text-white dark:bg-emerald-500',
  slate: 'bg-zinc-500 text-white dark:bg-zinc-500',
  violet: 'bg-violet-500/90 text-white dark:bg-violet-500',
  zinc: 'bg-zinc-700 text-white dark:bg-zinc-600',
} as const

export type IconTone = keyof typeof tones

export function Icon({ name, className }: { name: IconName; className?: string }) {
  const Glyph = icons[name]
  return <Glyph aria-hidden="true" className={cn('size-4 shrink-0', className)} />
}

export function IconTile({
  name,
  tone,
  className,
}: {
  name: IconName
  tone: IconTone
  className?: string
}) {
  const Glyph = icons[name]
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex size-8 shrink-0 items-center justify-center rounded-lg',
        tones[tone],
        className,
      )}
    >
      <Glyph className="size-4" />
    </span>
  )
}
