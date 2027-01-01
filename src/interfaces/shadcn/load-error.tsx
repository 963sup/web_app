import { Button } from './button'

export function LoadError({
  message,
  actionLabel = '重試',
  onAction,
}: {
  message: string
  actionLabel?: string
  onAction: () => void
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4 text-sm text-foreground"
    >
      <span className="min-w-0 wrap-anywhere">{message}</span>
      <Button variant="outline" className="min-h-11 px-5" onClick={onAction}>
        {actionLabel}
      </Button>
    </div>
  )
}
