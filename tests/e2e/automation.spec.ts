import { controls, identity } from './fixtures'
import { expect, test } from '@playwright/test'

for (const width of [390, 1366]) {
  test('Actions distinguishes read-only, empty and failed reads at ' + width, async ({ page }) => {
    const ui = controls(page)

    await page.setViewportSize({ width, height: 844 })
    let write = false
    let failed = false
    const flows: Array<Record<string, unknown>> = []
    await identity(page, async ({ action, operation }, send, route) => {
      if (action === 'current') return send({ userId: 'demo', providers: ['line'] })
      if (operation?.op === 'actions' && operation?.action === 'revisions') {
        return send({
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
        })
      }
      if (operation?.op === 'actions') {
        if (failed) return route.fulfill({ status: 403, json: null })
        return send({
          repositoryId: 'example',
          archived: false,
          canWrite: write,
          flows,
          runs: [],
          labels: [],
          milestones: [],
        })
      }
      return send({ pins: [] })
    })
    await page.goto('/studio/roadmap/actions')
    await expect(page.getByText('尚無自動化流程。')).toBeVisible()
    await expect(page.getByText('設定流程')).toHaveCount(0)
    write = true
    await page.reload()
    await page.getByText('設定流程', { exact: true }).click()
    await expect(ui.button('儲存')).toBeDisabled()
    await page.getByText('取消', { exact: true }).click()
    await expect(page.getByText('建立自動化流程')).toBeVisible()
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
    await expect(page.getByText('啟用流程', { exact: true })).toBeVisible()
    await expect(page.getByText('撤銷自動寫入', { exact: true })).toBeVisible()
    await expect(page.getByText('執行流程', { exact: true })).toHaveCount(0)
    await ui.button('版本歷史').click()
    await expect(page.getByText('v1 · Initial')).toBeVisible()
    failed = true
    await page.reload()
    await expect(page.getByText(/無法載入此頁面/)).toBeVisible()
    await expect(page.getByText('建立自動化流程')).toHaveCount(0)
    await expect(page.getByRole('alert')).toContainText('存取權限')
    failed = false
    await ui.button('重試', true).press('Enter')
    await expect(page.getByRole('main')).toBeFocused()
    await expect(ui.heading('Review · v2')).toBeVisible()
  })
}
