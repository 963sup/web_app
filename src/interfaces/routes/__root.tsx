import { HeadContent, Link, Outlet, Scripts, createRootRoute } from '@tanstack/react-router'
import '../app/styles/globals.css'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'web_app' },
    ],
  }),
  notFoundComponent: NotFound,
  component: Root,
})

function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-slate-950 p-6 text-slate-100">
      <div className="grid justify-items-center gap-3 text-center">
        <p className="text-lg font-semibold">找不到此頁面</p>
        <Link
          to="/"
          className="rounded bg-white px-4 py-2 text-sm font-medium text-slate-950 hover:bg-slate-200"
        >
          返回首頁
        </Link>
      </div>
    </main>
  )
}

function Root() {
  return (
    <html lang="zh-TW">
      <head>
        <HeadContent />
      </head>
      <body>
        <Outlet />
        <Scripts />
      </body>
    </html>
  )
}
