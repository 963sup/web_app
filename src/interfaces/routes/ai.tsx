import { Suspense, lazy, useMemo, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { fetchServerSentEvents, useChat } from '@tanstack/ai-react'
import { AssistantView, prepare } from '../../modules/ai/presentation/ai-assistant.components'
import type {
  AssistantLabels,
  AssistantTask,
} from '../../modules/ai/presentation/ai-assistant.components'
import { identitySessionQueryOptions } from '../../modules/identity/presentation/identity-session.query-options'
import { callWorkspace } from '../web/workspace-api'
import { sendIdentity } from '../web/identity-login'
import * as labels from '../i18n/generated/messages.js'

export const Route = createFileRoute('/ai')({
  validateSearch: (s: Record<string, unknown>): { topic?: string } =>
    typeof s.topic === 'string' && s.topic.trim() ? { topic: s.topic.trim().slice(0, 80) } : {},
  component: AssistantSession,
})

const Panel =
  import.meta.env.DEV && import.meta.env.VITE_AI_DEVTOOLS === 'true'
    ? lazy(async () => {
        const { TanStackDevtools } = await import('@tanstack/react-devtools')
        const { aiDevtoolsPlugin } = await import('@tanstack/react-ai-devtools')
        return { default: () => <TanStackDevtools plugins={[aiDevtoolsPlugin()]} /> }
      })
    : null

function AssistantSession() {
  const session = useQuery(identitySessionQueryOptions(() => sendIdentity('current')))
  if (session.isPending) return <p role="status">載入中…</p>
  if (!session.data || session.isError) return <p role="alert">請先登入後使用 AI 助手。</p>
  return <AssistantRoute key={session.data.userId} />
}

function AssistantRoute() {
  const { topic } = Route.useSearch()
  const taskRef = useRef<AssistantTask | 'general'>('general')
  const partialRef = useRef(false)
  const connection = useMemo(
    () => fetchServerSentEvents('/api/ai', () => ({ headers: { 'x-ai-task': taskRef.current } })),
    [],
  )
  const { sendMessage, messages, isLoading, error } = useChat({
    connection,
    threadId: 'assistant',
    onChunk(chunk) {
      if (chunk.type === 'RUN_ERROR' && chunk.message === 'INCOMPLETE') partialRef.current = true
    },
  })
  const assistantLabels = useMemo<AssistantLabels>(
    () => ({
      local: labels.ai_local(),
      review: labels.ai_review(),
      denied: labels.ai_denied(),
      preview: labels.ai_preview(),
      project: labels.ai_project(),
      enterprise: labels.ai_enterprise(),
      goal: labels.ai_goal(),
      query: labels.ai_query(),
      tasks: {
        inbox: labels.ai_inbox(),
        issues: labels.ai_issues(),
        tasks: labels.ai_tasks(),
        risk: labels.ai_risk(),
        approval: labels.ai_approval(),
        search: labels.ai_search(),
      },
    }),
    [],
  )

  return (
    <AssistantView
      topic={topic}
      labels={assistantLabels}
      messages={messages.map((m) => ({
        id: m.id,
        role: m.role === 'user' ? 'user' : 'assistant',
        parts: m.parts.map((p) => ({
          type: p.type,
          content: 'content' in p && typeof p.content === 'string' ? p.content : undefined,
        })),
      }))}
      isLoading={isLoading}
      errorMessage={error?.message ?? null}
      partial={partialRef.current}
      devtools={
        Panel ? (
          <Suspense fallback={null}>
            <Panel />
          </Suspense>
        ) : undefined
      }
      onSelectTask={(next) => {
        taskRef.current = next
      }}
      onPreview={(task, query) =>
        prepare(task, query, {
          inbox: () =>
            callWorkspace({ op: 'notification', action: 'list', unreadOnly: true, limit: 6 }),
          work: (kind, search) =>
            callWorkspace({ op: 'myWork', kind, state: 'open', scope: 'all', search, limit: 6 }),
          enterprise: (enterprise) =>
            callWorkspace({ op: 'enterprise', action: 'details', enterprise }),
          project: (owner, number) =>
            callWorkspace({ op: 'project', action: 'view', owner, number }),
          home: () => callWorkspace({ op: 'home' }),
        })
      }
      onSend={(text) => {
        partialRef.current = false
        void sendMessage(text)
      }}
    />
  )
}
