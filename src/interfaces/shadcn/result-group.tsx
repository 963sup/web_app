import type { ReactNode } from 'react'

export const row =
  'flex min-h-12 items-center gap-3 px-4 py-3 text-sm font-medium wrap-anywhere hover:bg-muted'
export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid min-w-0 content-start gap-2">
      <h2 className="text-sm font-semibold text-muted-foreground">{title}</h2>
      <div className="divide-y rounded-xl border bg-card">{children}</div>
    </section>
  )
}
