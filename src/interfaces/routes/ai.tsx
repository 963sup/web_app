import { createFileRoute } from '@tanstack/react-router'
import { fetchServerSentEvents, useChat } from '@tanstack/ai-react'
import { Suspense, lazy, useState } from 'react'
import { Button } from '../shadcn/button'
import { Textarea } from '../shadcn/textarea'

export const Route = createFileRoute('/ai')({
  validateSearch: (s: Record<string, unknown>): { topic?: string } =>
    typeof s.topic === 'string' && s.topic.trim() ? { topic: s.topic.trim().slice(0, 80) } : {},
  component: Assistant,
})
const Panel =
  import.meta.env.DEV && import.meta.env.VITE_AI_DEVTOOLS === 'true'
    ? lazy(async () => {
        const { TanStackDevtools } = await import('@tanstack/react-devtools')
        const { aiDevtoolsPlugin } = await import('@tanstack/react-ai-devtools')
        return { default: () => <TanStackDevtools plugins={[aiDevtoolsPlugin()]} /> }
      })
    : null
const connection = fetchServerSentEvents('/api/ai')
function Assistant() {
  const { topic } = Route.useSearch()
  const [text, setText] = useState(topic ? '請協助整理「' + topic + '」的下一步：' : '')
  const { sendMessage, messages, isLoading, error } = useChat({ connection, threadId: 'assistant' })
  return (
    <main className="mx-auto grid max-w-2xl gap-5 p-6">
      <h1 className="text-xl font-semibold">AI 助手</h1>
      <p className="text-sm text-muted-foreground">
        請先登入。每次只處理當前問題，請勿輸入機密資料。外部模型預設停用。
      </p>
      <section aria-live="polite" className="grid gap-3">
        {messages.map((m) => (
          <article key={m.id} className="whitespace-pre-wrap break-words rounded-lg border p-4">
            <strong>{m.role === 'user' ? '你' : 'AI 助手'}</strong>
            {m.parts.map((p, i) => (p.type === 'text' ? <p key={i}>{p.content}</p> : null))}
          </article>
        ))}
      </section>
      {error && <p role="alert">無法取得回覆，請確認登入狀態、模型開關與可用額度。</p>}
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (text.trim() && !isLoading) {
            void sendMessage(text.trim())
            setText('')
          }
        }}
      >
        <label htmlFor="prompt">你的問題</label>
        <Textarea
          className="min-h-28 rounded-lg border p-3"
          id="prompt"
          value={text}
          maxLength={1024}
          onChange={(e) => setText(e.target.value)}
        />
        <Button type="submit" disabled={isLoading || !text.trim()}>
          {isLoading ? '處理中…' : '送出'}
        </Button>
      </form>
      {Panel && (
        <Suspense fallback={null}>
          <Panel />
        </Suspense>
      )}
    </main>
  )
}
