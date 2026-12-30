import { expect, test } from '@playwright/test'

test('AI assistant sends a question and shows an offline response', async ({ page }) => {
  await page.route('**/api/identity', (route) =>
    route.fulfill({ json: { userId: 'demo', providers: [] } }),
  )
  await page.route('**/api/ai', (route) => {
    const last = route.request().postDataJSON().messages.at(-1)
    const prompt = last.parts?.[0]?.content ?? last.content
    if (prompt !== '測試問題') return route.abort()
    const chunks = [
      { type: 'RUN_STARTED', threadId: 'assistant', runId: 'demo' },
      { type: 'TEXT_MESSAGE_START', messageId: 'reply', role: 'assistant' },
      { type: 'TEXT_MESSAGE_CONTENT', messageId: 'reply', delta: '模擬回覆' },
      { type: 'TEXT_MESSAGE_END', messageId: 'reply' },
      { type: 'RUN_FINISHED', threadId: 'assistant', runId: 'demo', finishReason: 'stop' },
    ]
    return route.fulfill({
      contentType: 'text/event-stream',
      body: chunks.map((c) => 'data: ' + JSON.stringify(c) + '\n\n').join('') + 'data: [DONE]\n\n',
    })
  })
  await page.goto('/ai')
  await expect(page.getByRole('navigation', { name: '桌面主導航' })).toBeVisible()
  await page.getByLabel('你的問題').fill('測試問題')
  await page.getByRole('button', { name: '送出' }).click()
  await expect(page.getByText('模擬回覆')).toBeVisible()
})
