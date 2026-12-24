import { HeadContent, Link, Outlet, Scripts, createRootRoute } from '@tanstack/react-router'
import { AppShell } from './-shell'
import '../styles/globals.css'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { title: 'web_app' },
    ],
  }),
  notFoundComponent: NotFound,
  component: Root,
})

function NotFound() {
  return (
    <main className="grid min-h-[60dvh] place-items-center bg-background p-6 text-foreground">
      <div className="grid justify-items-center gap-3 text-center">
        <p className="text-lg font-semibold">找不到此頁面</p>
        <Link
          to="/"
          className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/80"
        >
          返回首頁
        </Link>
      </div>
    </main>
  )
}

function Root() {
  return (
    <html lang="zh-TW" className="dark">
      <head>
        <HeadContent />
      </head>
      <body>
        <AppShell>
          <Outlet />
        </AppShell>
        <Scripts />
      </body>
    </html>
  )
}
