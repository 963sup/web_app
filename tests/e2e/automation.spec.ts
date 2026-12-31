import { expect, test } from '@playwright/test'

for (const width of [390, 1366]) {
  test('Actions distinguishes read-only, empty and failed reads at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    let write = false
    let failed = false
    const flows: Array<Record<string, unknown>> = []
    await page.route('**/api/identity', async (route) => {
      const { action, operation } = route.request().postDataJSON()
      if (action === 'current')
        return route.fulfill({ json: { userId: 'demo', providers: ['line'] } })
      if (operation?.op === 'actions' && operation?.action === 'revisions') {
        return route.fulfill({
          json: {
            revisions: [
              {
                revision: 2,
                name: 'Review',
                closed: true,
                target: '#1 A',
                labels: [],
                people: [],
              },
              {
                revision: 1,
                name: 'Initial',
                closed: false,
                target: '#1 A',
                labels: [],
                people: [],
              },
            ],
          },
        })
      }
      if (operation?.op === 'actions') {
        if (failed) return route.fulfill({ status: 403, json: null })
        return route.fulfill({
          json: {
            repositoryId: 'example',
            archived: false,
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
    flows.push({
      id: 'check',
      name: 'Review',
      revision: 2,
      generation: 7,
      enabled: false,
      template: 'milestone@1',
      closed: true,
      approvalStatus: 'active',
      approvalAction: 'revoke',
      approver: 'Owner',
      canRun: false,
      nextEnabled: true,
      milestone: '00000000-0000-4000-8000-000000000010',
      target: '#1 A',
      labels: [],
      people: [],
    })
    await page.reload()
    await page.getByText('Review', { exact: true }).click()
    await expect(page.getByText('Review · v2')).toBeVisible()
    await expect(page.getByText('Enable workflow', { exact: true })).toBeVisible()
    await expect(page.getByText('撤銷自動寫入', { exact: true })).toBeVisible()
    await expect(page.getByText('Run workflow', { exact: true })).toHaveCount(0)
    await page.getByRole('button', { name: '版本歷史' }).click()
    await expect(page.getByText('v1 · Initial')).toBeVisible()
    failed = true
    await page.reload()
    await expect(page.getByText(/無法載入此頁面/)).toBeVisible()
    await expect(page.getByText('Choose a workflow')).toHaveCount(0)
  })
}
