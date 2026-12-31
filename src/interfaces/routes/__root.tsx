import { useAppearance, useDesktop } from './-appearance'
import { QueryClientProvider, useQuery } from '@tanstack/react-query'
import { HeadContent, Link, Outlet, Scripts, createRootRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { Pin, Shortcuts } from '../../modules/identity/presentation/identity-shortcuts.components'
import { identitySessionQueryOptions } from '../../modules/identity/presentation/identity-session.query-options'
import { sendIdentity } from '../web/identity-login'
import { callWorkspace } from '../web/workspace-api'
import { AppShell, PinSlotContext } from './-shell'
import { createWorkspaceQueryClient } from './-workspace'
import '../styles/globals.css'

export const Route = createRootRoute({
  head: () => ({
    links: [{ rel: 'manifest', href: '/manifest.webmanifest' }],
    meta: [
      { name: 'theme-color', content: '#101622' },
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

function SessionShell() {
  const desktop = useDesktop()
  const session = useQuery(identitySessionQueryOptions(() => sendIdentity('current')))
  return (
    <AppShell authenticated={Boolean(session.data?.userId)}>
      {session.data?.userId ? (
        <Shortcuts
          desktop={desktop}
          request={(action, target, adjacent) =>
            callWorkspace({
              op: 'pins',
              expectedUser: session.data?.userId ?? '',
              action,
              target,
              adjacent,
            })
          }
          key={session.data.userId}
          user={session.data.userId}
        >
          <PinSlotContext.Provider value={<Pin />}>
            <Outlet />
          </PinSlotContext.Provider>
        </Shortcuts>
      ) : (
        <Outlet />
      )}
    </AppShell>
  )
}

function Root() {
  const { dark, reduced } = useAppearance()
  useEffect(() => {
    if (import.meta.env.PROD && 'serviceWorker' in navigator)
      void navigator.serviceWorker
        .register('/sw.js')
        .catch(() => console.warn('Offline mode unavailable'))
  }, [])
  const [queryClient] = useState(createWorkspaceQueryClient)
  return (
    <html
      lang="zh-TW"
      className={dark ? 'dark' : ''}
      data-reduced-motion={reduced ? 'true' : undefined}
    >
      <head>
        <HeadContent />
      </head>
      <body>
        <QueryClientProvider client={queryClient}>
          <SessionShell />
        </QueryClientProvider>
        <Scripts />
      </body>
    </html>
  )
}
