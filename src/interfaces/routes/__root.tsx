import { HeadContent, Outlet, Scripts, createRootRoute } from '@tanstack/react-router'
import '../app/styles/globals.css'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'web_app' },
    ],
  }),
  component: Root,
})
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
