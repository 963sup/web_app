import { Panel } from '../features/governance/panel'
import { Login } from '../features/identity/login'
import { HomeBar } from '../features/workspace/home-bar'
import { createFileRoute } from '@tanstack/react-router'
import { title } from '../app/i18n/generated/messages.js'

export const Route = createFileRoute('/')({ component: Home })
function Home() {
  return (
    <main className="grid min-h-screen place-items-center content-center gap-6 p-5 bg-slate-950 text-white">
      <h1>{title({}, { locale: 'zh-TW' })}</h1>
      <Login
        panel={(userId) => (
          <div className="grid gap-4">
            <HomeBar key={'bar:' + userId} userId={userId} />
            <Panel key={userId} userId={userId} />
          </div>
        )}
      />
    </main>
  )
}
