import { expect, test } from '@playwright/test'

for (const width of [390, 1366]) {
  test('Actions distinguishes read-only, empty and failed reads at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    let write = false,
      failed = false
    const flows: Array<Record<string, unknown>> = []
    await page.route('**/api/identity', async (route) => {
      const { action, operation } = route.request().postDataJSON()
      if (action === 'current')
        return route.fulfill({ json: { userId: 'demo', providers: ['line'] } })
      if (operation?.op === 'actions') {
        if (failed) return route.fulfill({ status: 403, json: null })
        return route.fulfill({
          json: {
            repositoryId: 'example',
            canWrite: write,
            flows,
            runs: [],
            labels: [],
            milestones: [],
          },
        })
      }
      return route.fulfill({ json: { pins: [] } })
    })
    await page.goto('/studio/roadmap/actions')
    await expect(page.getByText('尚無工作流程。')).toBeVisible()
    await expect(page.getByText('Configure')).toHaveCount(0)
    write = true
    await page.reload()
    await page.getByText('Configure', { exact: true }).click()
    await expect(page.getByRole('button', { name: '儲存' })).toBeDisabled()
    await page.getByText('取消', { exact: true }).click()
    await expect(page.getByText('Choose a workflow')).toBeVisible()
    const disabled = { id: 'check', name: 'Review', revision: 2, generation: 7, enabled: false }
    flows.push({
      ...disabled,
      closed: true,
      approved: true,
      approvalAction: 'revoke',
      canRun: false,
      nextEnabled: true,
      approver: 'Owner',
      target: '#1 A',
      labels: [],
    })
    await page.reload()
    await page.getByText('Review', { exact: true }).click()
    await expect(page.getByText('Review · v2')).toBeVisible()
    await expect(page.getByText('Enable workflow', { exact: true })).toBeVisible()
    await expect(page.getByText('撤銷自動寫入', { exact: true })).toBeVisible()
    await expect(page.getByText('Run workflow', { exact: true })).toHaveCount(0)
    failed = true
    await page.reload()
    await expect(page.getByText(/無法載入此頁面/)).toBeVisible()
    await expect(page.getByText('Choose a workflow')).toHaveCount(0)
  })
}
