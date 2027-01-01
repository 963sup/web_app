import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.route('**/api/identity', (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (action === 'current')
      return route.fulfill({ json: { userId: 'demo', providers: ['line'] } })
    if (operation?.op === 'pins') return route.fulfill({ json: { pins: [] } })
    return route.fulfill({
      json: {
        kind: 'organization',
        org: 'studio',
        name: 'Studio',
        role: 'owner',
        canAdmin: true,
        payroll: true,
        salaries: true,
        repos: [],
        teams: [],
        projects: [],
      },
    })
  })
})
test('document history stays read-only and a conflict preserves the draft until explicit reload', async ({
  page,
}) => {
  let version = 1
  await page.route('**/api/identity', (route) => {
    const { operation: op } = route.request().postDataJSON()
    if (op?.op !== 'documents') return route.fallback()
    const reply = (json: object) => route.fulfill({ json })
    if (op.action === 'update') {
      expect(op.expectedVersion).toBe(version)
      version++
      if (version === 2) return reply({ kind: 'conflict', currentVersion: 2 })
    }
    const document = {
      id: 'd1',
      organizationId: 'studio',
      title: '指南',
      currentVersion: version,
      createdByLabel: 'Demo',
      createdAt: 1,
      updatedByLabel: 'Demo',
      updatedAt: 2,
    }
    const revision = {
      documentId: 'd1',
      organizationId: 'studio',
      title: '指南',
      version: op.version ?? version,
      authorLabel: 'Demo',
      createdAt: 1,
      content: '文字',
    }
    if (op.action === 'list') return reply({ canEdit: true, documents: [document] })
    if (op.action === 'update') return reply({ kind: 'updated', document, revision })
    if (op.action === 'revisions')
      return reply({
        canEdit: true,
        document,
        revisions: [
          { documentId: 'd1', title: '指南', version: 1, authorLabel: 'Demo', createdAt: 1 },
        ],
      })
    return reply({ canEdit: true, document, revision })
  })
  await page.goto('/studio?section=documents')
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await click('指南')
  await click('編輯文件')
  const title = page.getByLabel('文件標題')
  await title.fill('我的草稿')
  await click('儲存新版本')
  await expect(page.getByText(/版本衝突/)).toBeVisible()
  await expect(title).toHaveValue('我的草稿')
  await click('載入最新版本')
  await expect(title).toHaveValue('指南')
  await click('儲存新版本')
  await expect(page.getByText(/已儲存新版本 v3/)).toBeVisible()
  await click('關閉')
  await click('歷史版本')
  await page.getByRole('button', { name: /v1 · 指南/ }).click()
  await expect(page.getByText(/正在唯讀/)).toBeVisible()
  await expect(page.getByRole('button', { name: '編輯文件' })).toHaveCount(0)
})
test('security shows both lists, protects last login method and confirms logout', async ({
  page,
}) => {
  let ended = false
  await page.route('**/api/identity', (route) => {
    const { operation: op } = route.request().postDataJSON()
    if (op?.op === 'methods')
      return route.fulfill({ json: [{ id: 'line', provider: 'line', boundAt: 1 }] })
    if (op?.op === 'sessions')
      return route.fulfill({ json: [{ id: 's', current: true, issued: 1, expires: 2 }] })
    if (op?.op === 'logoutAll') {
      ended = true
      return route.fulfill({ json: { signedOut: false } })
    }
    return route.fallback()
  })
  await page.goto('/profile/settings/security')
  await expect(page.getByRole('button', { name: '解除綁定' })).toBeDisabled()
  await expect(page.getByText(/目前裝置/)).toBeVisible()
  await page.getByRole('button', { name: '登出所有裝置' }).click()
  expect(ended).toBe(false)
  await page.getByRole('button', { name: '確認登出全部' }).click()
  await expect.poll(() => ended).toBe(true)
})
test('member invitations load on demand and revoke only the confirmed invitation', async ({
  page,
}) => {
  let reads = 0,
    revoked = false
  await page.route('**/api/identity', (route) => {
    const { operation: op } = route.request().postDataJSON()
    if (op?.op === 'members') return route.fulfill({ json: [] })
    if (op?.op === 'sent') {
      reads++
      return route.fulfill({
        json: revoked
          ? []
          : [
              {
                id: 'invite',
                org: 'studio',
                target: 'demo2',
                label: 'Demo Two',
                status: 'pending',
                expired: false,
                canRespond: false,
                canRevoke: true,
              },
            ],
      })
    }
    if (op?.op === 'revoke') {
      expect(op.target).toBe('demo2')
      expect(op.id).toBe('invite')
      revoked = true
      return route.fulfill({ json: {} })
    }
    return route.fallback()
  })
  await page.goto('/studio?section=members')
  const invite = page.getByRole('button', { name: '邀請成員' })
  await expect(invite).toBeVisible()
  expect(reads).toBe(0)
  await invite.click()
  await expect(page.getByText(/Demo Two/)).toBeVisible()
  await page.getByRole('button', { name: '撤銷', exact: true }).click()
  expect(revoked).toBe(false)
  await page.getByRole('button', { name: '確認撤銷' }).click()
  await expect(page.getByText(/目前沒有已送出的邀請/)).toBeVisible()
})

test('settlement decisions and payment stay attached to the eligible row', async ({ page }) => {
  const commands: Array<unknown> = []
  await page.route('**/api/identity', (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (action !== 'workforce') return route.fallback()
    if (operation.action === 'payrollView')
      return route.fulfill({
        json: {
          activeLocationPolicy: null,
          attendance: null,
          members: [],
          catalog: [],
          approvedTimesheets: [],
          settlementRows: [
            { timesheetId: 'a', label: 'Alice', amount: 300, canDecide: true, canPay: false },
            { timesheetId: 'b', label: 'Bob', amount: 240, canDecide: false, canPay: true },
          ],
        },
      })
    commands.push(operation)
    return route.fulfill({ json: { id: operation.timesheetId } })
  })
  await page.goto('/studio?section=settlement')
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await click('審核結算')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Alice')
  await dialog.locator('input[name="reason"]').fill('wrong hours')
  await dialog.getByRole('combobox').selectOption('rejected')
  await click('確認審核結算')
  await expect(dialog).toHaveCount(0)
  await click('付款結算')
  await expect(dialog).toContainText('Bob')
  await click('取消')
  await expect(dialog).toHaveCount(0)
  expect(commands).toHaveLength(1)
  await click('付款結算')
  await click('確認付款結算')
  await expect(page.getByText('付款結算完成')).toBeVisible()
  expect(commands).toEqual([
    {
      action: 'decideSettlement',
      organizationId: 'studio',
      timesheetId: 'a',
      reason: 'wrong hours',
      status: 'rejected',
    },
    { action: 'paySettlement', organizationId: 'studio', timesheetId: 'b' },
  ])
})

test('organization audit reads are restricted to owners', async ({ page }) => {
  const scopes: Array<string> = []
  await page.route('**/api/identity', (route) => {
    const { operation: op } = route.request().postDataJSON()
    if (op?.op === 'audit') {
      scopes.push(op.scopeId)
      return route.fulfill({ json: [] })
    }
    if (op?.op === 'owner' && op.owner === 'other')
      return route.fulfill({
        json: {
          kind: 'organization',
          org: 'other',
          name: 'Other',
          role: 'member',
          canAdmin: false,
          repos: [],
          teams: [],
          projects: [],
        },
      })
    return route.fallback()
  })
  await page.goto('/studio?section=audit')
  await expect(page.getByText('目前尚無任何組織治理稽核紀錄。')).toBeVisible()
  await page.goto('/other?section=audit')
  await expect(page.getByText('只有組織擁有者可檢視稽核紀錄。')).toBeVisible()
  expect(scopes).toEqual(['studio'])
})
