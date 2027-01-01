import { controls, identity, settlement, signedIn, studio } from './fixtures'
import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await signedIn(page, (_body, send) => {
    return send(studio({ payroll: true, salaries: true }))
  })
})
test('document history stays read-only and a conflict preserves the draft until explicit reload', async ({
  page,
}) => {
  const ui = controls(page)

  let version = 1
  await identity(page, ({ operation: op }, reply, route) => {
    if (op?.op !== 'documents') return route.fallback()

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
  await ui.button(/v1 · 指南/).click()
  await expect(page.getByText(/正在唯讀/)).toBeVisible()
  await expect(ui.button('編輯文件')).toHaveCount(0)
})
test('security shows both lists, protects last login method and confirms logout', async ({
  page,
}) => {
  const ui = controls(page)

  let ended = false
  await identity(page, ({ operation: op }, send, route) => {
    if (op?.op === 'methods') return send([{ id: 'line', provider: 'line', boundAt: 1 }])
    if (op?.op === 'sessions') return send([{ id: 's', current: true, issued: 1, expires: 2 }])
    if (op?.op === 'logoutAll') {
      ended = true
      return send({ signedOut: false })
    }
    return route.fallback()
  })
  await page.goto('/profile/settings/security')
  await expect(ui.button('解除綁定')).toBeDisabled()
  await expect(page.getByText(/目前裝置/)).toBeVisible()
  await ui.button('登出此裝置', true).press('Enter')
  await expect(page.getByRole('dialog')).toContainText('目前裝置')
  await expect(ui.button('取消')).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(ui.button('確認登出此裝置')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(ui.button('取消')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(ui.button('登出此裝置', true)).toBeFocused()
  await ui.button('登出所有裝置').click()
  expect(ended).toBe(false)
  await ui.button('確認登出全部').click()
  await expect.poll(() => ended).toBe(true)
})
test('member invitations load on demand and revoke only the confirmed invitation', async ({
  page,
}) => {
  const ui = controls(page)

  let reads = 0,
    revoked = false
  await identity(page, ({ operation: op }, send, route) => {
    if (op?.op === 'members')
      return send(
        ['Mina', 'Kai'].map((label) => ({
          label,
          userId: label,
          org: 'studio',
          role: 'member',
          roleAction: 'owner',
          canRemove: true,
        })),
      )
    if (op?.op === 'remove') throw Error('Cancelled removal must not write')
    if (op?.op === 'sent') {
      reads++
      return send(
        revoked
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
      )
    }
    if (op?.op === 'revoke') {
      expect(op.target).toBe('demo2')
      expect(op.id).toBe('invite')
      revoked = true
      return send({})
    }
    return route.fallback()
  })
  await page.goto('/studio?section=members')
  await ui.searchbox('搜尋已載入成員').fill('kai')
  await expect(page.getByText('Mina')).toHaveCount(0)
  await ui.button('移除', true).click()
  await expect(page.getByRole('dialog')).toContainText('Kai · studio')
  await ui.button('取消').click()
  const invite = ui.button('邀請成員')
  await expect(invite).toBeVisible()
  expect(reads).toBe(0)
  await invite.click()
  await expect(page.getByText(/Demo Two/)).toBeVisible()
  await ui.button('撤銷', true).click()
  expect(revoked).toBe(false)
  await ui.button('確認撤銷').click()
  await expect(page.getByText(/目前沒有已送出的邀請/)).toBeVisible()
})

test('settlement decisions and payment stay attached to the eligible row', async ({ page }) => {
  const ui = controls(page)

  const commands: Array<unknown> = []
  await identity(page, ({ action, operation }, send, route) => {
    if (action !== 'workforce') return route.fallback()
    if (operation.action === 'payrollView')
      return send({
        approvedTimesheets: [],
        settlementRows: [
          settlement('previous', 'Alice', 300, 'review', 1),
          settlement('a', 'Alice', 300, 'review', 2),
          settlement('b', 'Bob', 240, 'pay'),
        ],
      })
    commands.push(operation)
    return send({ id: operation.timesheetId })
  })
  await page.goto('/studio?section=settlement')
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  const reviews = page.getByRole('listitem').filter({ has: ui.button('審核結算') })
  await expect(reviews).toHaveCount(2)
  expect(await reviews.first().innerText()).not.toBe(await reviews.last().innerText())
  await reviews.last().getByRole('button').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Alice')
  await dialog.locator('input[name="reason"]').fill('wrong hours')
  await dialog.getByRole('combobox').selectOption('rejected')
  await click('確認審核結算')
  await expect(dialog).toHaveCount(0)
  await expect(ui.button('付款結算', true)).toHaveCount(0)
  await click('待付 · 1')
  await expect(ui.button('審核結算', true)).toHaveCount(0)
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
  await identity(page, ({ operation: op }, send, route) => {
    if (op?.op === 'audit') {
      scopes.push(op.scopeId)
      return send([])
    }
    if (op?.op === 'owner' && op.owner === 'other')
      return send(studio({ org: 'other', name: 'Other', role: 'member', canAdmin: false }))
    return route.fallback()
  })
  await page.goto('/studio?section=audit')
  await expect(page.getByText('目前尚無任何組織治理稽核紀錄。')).toBeVisible()
  await page.goto('/other?section=audit')
  await expect(page.getByText('只有組織擁有者可檢視稽核紀錄。')).toBeVisible()
  expect(scopes).toEqual(['studio'])
})

test('enterprise policy edits are cancellable and save only changed permissions', async ({
  page,
}) => {
  const ui = controls(page)
  const writes: Array<unknown> = []
  const policy = {
    allowInternalRepositories: true,
    allowOutsideCollaborators: true,
    maxBasePermission: 'write',
  }
  await identity(page, ({ operation: o }, send, route) => {
    if (o?.op !== 'enterprise') return route.fallback()
    if (o.action === 'details')
      return send({ name: 'Atlas', admin: true, teams: [], links: [], policy })
    writes.push(o)
    policy.allowOutsideCollaborators = false
    return send({ policy })
  })
  await page.goto('/enterprises/atlas?section=policies')
  const outside = page.getByLabel('外部協作者', { exact: true })
  await outside.selectOption('false')
  await ui.button('取消').click()
  await expect(outside).toHaveValue('true')
  expect(writes).toEqual([])
  await outside.selectOption('false')
  await ui.button(/儲存政策/).click()
  await expect(ui.button('儲存政策', true)).toBeDisabled()
  await expect(outside).toHaveValue('false')
  expect(writes).toEqual([
    { op: 'enterprise', action: 'policy', enterprise: 'atlas', allowOutsideCollaborators: false },
  ])
})
