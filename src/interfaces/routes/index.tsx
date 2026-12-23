import { createFileRoute } from '@tanstack/react-router'
import { title } from '../app/i18n/generated/messages.js'

export const Route = createFileRoute('/')({ component: Home })
function Home() {
  return (
    <main className="grid min-h-screen place-items-center bg-slate-950 text-white">
      <h1>{title({}, { locale: 'zh-TW' })}</h1>
    </main>
  )
}
