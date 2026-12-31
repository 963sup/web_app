import { Button } from './button'

/** Business-neutral inline load failure notice with an optional recovery action. */
export function LoadError({
  message,
  actionLabel,
  onAction,
}: {
  message: string
  actionLabel: string
  onAction: () => void
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-2 border-y border-destructive/40 py-2.5 text-sm text-destructive"
    >
      <span>{message}</span>
      <Button variant="outline" size="sm" onClick={onAction}>
        {actionLabel}
      </Button>
    </div>
  )
}
