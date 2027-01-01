import { controls, home, signedIn, studio } from './fixtures'
import { expect, test } from '@playwright/test'

test('anonymous login has no authenticated navigation', async ({ page }) => {
  const ui = controls(page)

  await page.route('**/api/identity', (route) => route.fulfill({ json: null }))
  await page.goto('/')
  await expect(ui.heading('歡迎使用工作區')).toBeVisible()
  await expect(ui.navigation('行動主導航')).toHaveCount(0)
  await expect(ui.navigation('桌面主導航')).toHaveCount(0)
})

test('My Work keeps a failed page retryable and isolates the next filter', async ({ page }) => {
  const ui = controls(page)

  let unavailable = true
  await signedIn(page, ({ operation: o }, send, route) => {
    if (o?.op !== 'myWork') return send(home())
    if (o.cursor && unavailable) {
      unavailable = false
      return route.fulfill({ status: 503, json: { error: 'offline' } })
    }
    const number = o.state === 'closed' ? 3 : o.cursor ? 2 : 1
    return send({
      kind: 'issues',
      items: [
        {
          id: String(number),
          owner: 'dev',
          repo: 'app',
          number,
          title: 'Work item ' + number,
          state: o.state,
          authorLabel: 'Demo',
          labels: [],
          assigneeLabels: [],
          commentCount: 0,
          updatedAt: 1,
        },
      ],
      nextCursor: number === 1 ? 'next' : null,
      facets: { repositories: [], authors: [], assignees: [], labels: [] },
    })
  })
  await page.goto('/?section=issues')
  const more = ui.button('載入更多')
  await more.click()
  await expect(page.getByText('無法載入更多項目，請稍後重試。')).toBeVisible()
  await expect(page.getByText('Work item 1')).toBeVisible()
  await more.click()
  await expect(page.getByText('Work item 2')).toBeVisible()
  await ui.button('重新整理', true).click()
  await expect(page.getByText('Work item 2')).toBeVisible()
  await page.getByLabel('議題狀態').selectOption('closed')
  await expect(page.getByText('Work item 3')).toBeVisible()
  await expect(page.getByText('Work item 2')).toHaveCount(0)
})

test('personal workday isolates organizations, preserves context and never clocks out on navigation', async ({
  page,
}) => {
  const ui = controls(page)

  const reads: Array<string> = []
  const writes: Array<string> = []
  let fail = true
  await page.setViewportSize({ width: 320, height: 800 })
  await signedIn(page, ({ operation: o }, send, route) => {
    if (o?.op === 'home')
      return send(
        home({
          organizations: [
            { org: 'studio', role: 'member' },
            { org: 'design', role: 'member' },
          ],
        }),
      )
    if (o?.op === 'owner') return send(studio({ role: 'member', canAdmin: false }))
    if (o?.action === 'workday') {
      reads.push(o.organizationId)
      if (o.organizationId === 'design') {
        if (fail) {
          fail = false
          return route.fulfill({ status: 503, json: { error: 'offline' } })
        }
        return send({ clockInAt: null, elsewhere: true, shift: null, missing: 0 })
      }
      return send({
        clockInAt: 1700000000000,
        elsewhere: false,
        shift: { startAt: 1700000000000, endAt: 1700003600000, team: 'engineering', away: true },
        missing: 1,
      })
    }
    if (o?.action === 'view')
      return send({
        attendance: { organizationId: 'studio', clockInAt: 1700000000000 },
        activeLocationPolicy: null,
        members: [],
      })
    if (o?.action) writes.push(o.action)
    return send(null)
  })
  await page.goto('/?org=unknown')
  const org = page.getByLabel('工作組織')
  await expect(page.getByText('上班中', { exact: true })).toBeVisible()
  expect(reads).toEqual(['studio'])
  await expect(page.getByText(/與核准假期重疊/)).toBeVisible()
  await expect(ui.link(/前往補登/)).toHaveAttribute('href', /studio.*timesheet/)
  await org.selectOption('design')
  await expect(page.getByRole('alert')).toContainText('無法取得出勤狀態')
  await expect(page.getByText('上班中', { exact: true })).toHaveCount(0)
  await ui.button('重試', true).click()
  await expect(page.getByText('有進行中的出勤')).toBeVisible()
  await expect(page.getByText('前往補登')).toHaveCount(0)
  await page.reload()
  await expect(org).toHaveValue('design')
  await org.selectOption('studio')
  await page.getByText('前往下班打卡').click()
  await expect(ui.button('確認下班打卡')).toBeVisible()
  await expect(ui.button('下班打卡', true)).toHaveCount(0)
  await ui.button('取消', true).click()
  await expect(ui.button('下班打卡', true)).toBeVisible()
  expect(writes).toEqual([])
  await page.goBack()
  await expect(org).toHaveValue('studio')
  await expect(page.getByText('前往補登')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
