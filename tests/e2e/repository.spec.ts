import { expect, test } from '@playwright/test'

test('outside collaborator opens a direct share with read-only controls', async ({ page }) => {
  let starred = false
  let watch = 'participating',
    deny = false
  await page.route('**/api/identity', async (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (operation?.op === 'myWork') return route.fulfill({ json: { items: [] } })
    if (operation?.op === 'recommendedRepos')
      return route.fulfill({
        json: { items: starred ? [] : [{ owner: 'studio', name: 'roadmap' }] },
      })
    if (operation?.op === 'weeklyTrending')
      return route.fulfill({
        json: { items: [{ owner: 'studio', name: 'roadmap', count: starred ? 3 : 2 }] },
      })
    if (operation?.op === 'activityFeed')
      return route.fulfill({
        json: {
          items: [
            { kind: 'star', user: 'alex', owner: 'studio', name: 'roadmap', createdAt: Date.now() },
          ],
        },
      })
    if (operation?.op === 'achievements')
      return route.fulfill({ json: { handle: 'demo', badges: [] } })
    if (operation?.op === 'pins') return route.fulfill({ json: { pins: [] } })
    if (action === 'current')
      return route.fulfill({ json: { userId: 'demo', providers: ['line'] } })
    if (operation?.op === 'home')
      return route.fulfill({
        json: {
          userId: 'demo',
          handle: 'demo',
          organizations: [],
          personalRepos: [],
          sharedRepos: [{ owner: 'studio', name: 'roadmap', permission: 'read' }],
          personalProjects: [],
          enterprises: [],
        },
      })
    if (operation?.op === 'star') {
      starred = operation.active
      return route.fulfill({ json: { starred } })
    }
    if (operation?.op === 'stars')
      return route.fulfill({
        json: starred ? [{ owner: 'studio', name: 'roadmap', permission: 'read' }] : [],
      })
    if (operation?.op === 'subscription' && operation.action === 'setRepository') {
      if (deny) return route.fulfill({ status: 403, json: { error: 'Denied' } })
      watch = operation.state
      return route.fulfill({ json: { state: watch } })
    }
    if (operation?.op === 'repo' && operation.owner === 'studio' && operation.repo === 'roadmap')
      return route.fulfill({
        json: {
          ownerHandle: 'studio',
          ownerKind: 'organization',
          name: 'roadmap',
          description: 'Milestones',
          permission: 'read',
          accessPaths: [{ kind: 'team', level: 'read' }],
          visibility: 'private',
          affiliated: false,
          grantChoices: { teams: [], enterpriseTeams: [] },
          grants: [],
          canWrite: false,
          canAdmin: false,
          starred,
          starCount: Number(starred),
          subscription: watch,
          counts: { issues: 0, discussions: 0, watchers: 0 },
        },
      })
    return route.fulfill({ json: [] })
  })
  await page.goto('/')
  await page.getByRole('link', { name: /^儲存庫/ }).click()
  await page.getByRole('link', { name: /studio\/roadmap/ }).click()
  await expect(page.getByText('私有')).toBeVisible()
  await expect(page.getByText('權限：讀取')).toBeVisible()
  await page.getByText('我的權限來源').click()
  await expect(page.getByText('組織團隊 · 讀取')).toBeVisible()
  await expect(page.getByText('Milestones')).toBeVisible()
  await expect(page.locator('a[href*="section=watchers"]')).toBeVisible()
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/studio/roadmap?section=watchers')
  await expect(page.getByText('Milestones')).toBeVisible()
  await expect(page.locator('a[href*="section=watchers"]')).toBeHidden()
  await expect(page.getByRole('combobox', { name: '儲存庫通知' })).toBeVisible()
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/explore')
  const feed = page.getByRole('heading', { name: '追蹤動態' }).locator('..')
  await expect(feed.getByRole('link', { name: '@alex' })).toHaveAttribute('href', '/alex')
  await feed.getByRole('link', { name: 'studio/roadmap' }).click()
  await expect(page.getByText('Milestones')).toBeVisible()
  await page.goto('/explore')
  const recommendations = page.getByRole('heading', { name: '為你推薦' })
  await recommendations.locator('..').getByRole('link', { name: 'studio/roadmap' }).click()
  await page.getByRole('button', { name: /加星 0/ }).click()
  await expect(page.getByRole('button', { name: /取消加星 1/ })).toBeVisible()
  await page.goto('/explore')
  await expect(page.getByText('近 7 天 ★ 3')).toBeVisible()
  await expect(recommendations).toHaveCount(0)
  const weekly = page.getByRole('heading', { name: '本週熱門儲存庫' }).locator('..')
  await weekly.getByRole('link', { name: /studio\/roadmap.*近 7 天 ★ 3/ }).click()
  await expect(page.getByRole('button', { name: /取消加星 1/ })).toBeVisible()
  await page.goto('/profile')
  await page.getByRole('button', { name: '我的 Stars' }).click()
  await page.getByRole('link', { name: /studio\/roadmap/ }).click()
  await page.getByRole('button', { name: /取消加星 1/ }).click()
  await expect(page.getByRole('button', { name: /加星 0/ })).toBeVisible()
  const select = page.getByRole('combobox', { name: '儲存庫通知' })
  await expect(select).toHaveValue('participating')
  for (const state of ['watching', 'ignored', 'participating']) {
    await select.selectOption(state)
    await expect(select).toHaveValue(state)
    await page.reload()
    await expect(select).toHaveValue(state)
  }
  deny = true
  await select.selectOption('watching')
  await expect(page.getByRole('alert')).toContainText('無法更新儲存庫通知')
  await expect(select).toHaveValue('participating')
  await expect(page.getByRole('button', { name: '儲存' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /^成員/ })).toHaveCount(0)
  await page.goto('/studio/roadmap?section=access')
  await expect(page.getByRole('heading', { name: 'roadmap' })).toBeVisible()
  await expect(page.getByRole('button', { name: /添加成員|添加團隊/ })).toHaveCount(0)
})

test('enterprise member reads across organizations without admin controls', async ({ page }) => {
  await page.route('**/api/identity', async (route) => {
    const { action, operation } = route.request().postDataJSON()
    if (operation?.op === 'pins') return route.fulfill({ json: { pins: [] } })
    if (action === 'current')
      return route.fulfill({ json: { userId: 'demo', providers: ['line'] } })
    if (operation?.op === 'home')
      return route.fulfill({
        json: {
          userId: 'demo',
          handle: 'demo',
          organizations: [],
          personalRepos: [],
          sharedRepos: [],
          personalProjects: [],
          enterprises: ['acme'],
        },
      })
    if (operation?.op === 'enterprise' && operation.action === 'details')
      return route.fulfill({
        json: {
          name: 'Acme',
          admin: false,
          teams: [],
          links: [{ org: 'studio', active: true, id: null }],
        },
      })
    if (operation?.op === 'owner' && operation.owner === 'studio')
      return route.fulfill({
        json: {
          kind: 'organization',
          org: 'studio',
          name: 'Studio',
          role: 'member',
          canAdmin: false,
          repos: [{ name: 'brief', permission: 'read' }],
          teams: [],
          projects: [],
        },
      })
    if (operation?.op === 'repo' && operation.owner === 'studio' && operation.repo === 'brief')
      return route.fulfill({
        json: {
          ownerHandle: 'studio',
          ownerKind: 'organization',
          name: 'brief',
          description: 'Quarterly brief',
          permission: 'read',
          visibility: 'internal',
          affiliated: true,
          grantChoices: { teams: [], enterpriseTeams: [] },
          grants: [],
          canWrite: false,
          canAdmin: false,
          subscription: null,
          counts: { issues: 0, discussions: 0, projects: 0, watchers: 0 },
        },
      })
    return route.fulfill({ json: [] })
  })
  await page.goto('/')
  await page.getByRole('link', { name: /^企業/ }).click()
  const company = page.getByRole('link', { name: 'acme', exact: true })
  await expect(company).toHaveAttribute('href', '/enterprises/acme')
  await company.click()
  await expect(page.getByText('/enterprises/acme', { exact: false })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Acme' })).toBeVisible()
  await expect(page).toHaveURL(/\/enterprises\/acme$/)
  await page.getByRole('link', { name: /^企業團隊/ }).click()
  await expect(page.getByRole('heading', { name: '企業團隊', level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: '建立企業團隊' })).toHaveCount(0)
  await page.getByRole('link', { name: '返回企業總覽' }).click()
  await page.getByRole('link', { name: /^所屬組織/ }).click()
  await expect(page.getByRole('heading', { name: '所屬組織', level: 1 })).toBeVisible()
  await expect(page.getByRole('button', { name: /解除歸屬|建立企業團隊/ })).toHaveCount(0)
  const orgLink = page.getByRole('link', { name: /^studio.*已歸屬/ })
  await expect(orgLink).toHaveAttribute('href', '/studio')
  await orgLink.click()
  await page.getByRole('link', { name: /^儲存庫/ }).click()
  const repoLink = page.getByRole('link', { name: /^brief/ })
  await expect(repoLink).toHaveAttribute('href', '/studio/brief')
  await repoLink.click()
  await expect(page.getByText('Quarterly brief')).toBeVisible()
  await expect(page.getByRole('button', { name: /儲存|切換為/ })).toHaveCount(0)
})

for (const ownerKind of ['personal', 'organization']) {
  test(ownerKind + ' repository grants by owner type', async ({ page }) => {
    const org = ownerKind === 'organization'
    let policy: Record<string, unknown> = { mode: 'unrestricted', maxAccuracy: 100 }
    const grants: Array<{ type: string; target: string; label: string; level: string }> = []
    await page.route('**/api/identity', async (route) => {
      const { action, operation: o } = route.request().postDataJSON()
      if (o?.op === 'pins') return route.fulfill({ json: { pins: [] } })
      if (action === 'current')
        return route.fulfill({ json: { userId: 'demo', providers: ['line'] } })
      if (o?.op === 'home')
        return route.fulfill({
          json: {
            userId: 'demo',
            handle: 'demo',
            organizations: [],
            personalRepos: [],
            sharedRepos: [],
            personalProjects: [],
            enterprises: [],
          },
        })
      if (
        action === 'workforce' &&
        o.organizationId === 'studio' &&
        o.repositoryName === 'roadmap'
      ) {
        if (o.action === 'resolveWorkplace')
          return route.fulfill({
            json: { latitude: 24, longitude: 120, formattedAddress: '測試路 1 號' },
          })
        if (o.action === 'configureLocationPolicy') policy = o.policy
        return route.fulfill({ json: policy })
      }
      if (o?.op === 'repo')
        return route.fulfill({
          json: {
            canConfigureLocation: org,
            ownerKind,
            counts: { issues: 0, discussions: 0, projects: 0, watchers: 0 },
            starCount: 0,
            subscription: 'participating',
            ownerHandle: 'studio',
            name: 'roadmap',
            permission: 'admin',
            visibility: 'private',
            canAdmin: true,
            canManage: true,
            canManageAccess: true,
            archiveAction: 'archive',
            canWrite: true,
            revision: 1,
            repositoryId: 'demo',
            sources: [],
            grantLevels: org
              ? ['read', 'triage', 'moderate', 'write', 'maintain', 'admin']
              : ['read', 'write'],
            canGrantTeam: org,
            canGrantEnterpriseTeam: false,
            grants: grants.map((g) => ({
              ...g,
              changeAction: g.type === 'team' ? 'team' : 'grant',
              removeAction: g.type === 'team' ? 'unteam' : 'revoke',
            })),
            grantChoices: {
              members:
                org && !grants.some((g) => g.type === 'user')
                  ? [{ userId: 'alex-id', label: '@alex' }]
                  : [],
              teams: grants.some((g) => g.type === 'team') ? [] : ['design'],
              enterpriseTeams: [],
            },
          },
        })
      if (
        o?.op === 'repository' &&
        o.kind === ownerKind &&
        o.confirmed &&
        o.repositoryId === 'demo' &&
        o.revision === 1
      ) {
        if (
          (o.action === 'grant' && o.target === (org ? 'alex-id' : '@alex')) ||
          (org && o.action === 'team' && o.target === 'design')
        ) {
          const current = grants.find((g) => g.target === o.target)
          if (current) current.level = o.level
          else
            grants.push({
              type: o.action === 'grant' ? 'user' : 'team',
              target: o.target,
              label: o.action === 'grant' ? '@alex' : o.target,
              level: o.level,
            })
        }
      }
      return route.fulfill({ json: [] })
    })
    if (org) await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/studio/roadmap')
    const accessLabel = org ? '成員' : '協作者'
    const access = page.getByRole('link', { name: new RegExp('^' + accessLabel) })
    await expect(access).toContainText('0')
    await access.click()
    await expect(page.getByRole('heading', { name: accessLabel, exact: true })).toBeVisible()
    await expect(page.getByPlaceholder('更新儲存庫簡介')).toHaveCount(0)
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    await button(org ? '添加成員' : '添加協作者').click()
    await expect(button(org ? '添加協作者' : '添加成員')).toHaveCount(0)
    await expect(button('添加團隊')).toHaveCount(org ? 1 : 0)
    const role = page.getByLabel('儲存庫角色')
    await expect(role.locator('option')).toHaveCount(org ? 6 : 2)
    if (org) {
      await expect(page.locator('input[name=target]')).toHaveCount(0)
      await page.getByLabel('選擇授權成員').selectOption({ label: '@alex' })
    } else await page.getByPlaceholder('協作者 @handle').fill('@alex')
    await role.selectOption('write')
    await button('授權').click()
    await button('確認變更').click()
    await expect(page.getByLabel('變更 @alex 的角色')).toHaveValue('write')
    if (org) {
      await button('添加團隊').click()
      await page.getByLabel('選擇授權團隊').selectOption('design')
      await role.selectOption('triage')
      await button('授權').click()
      await button('確認變更').click()
      await expect(page.getByLabel('變更 design 的角色')).toHaveValue('triage')
      for (const [type, label] of [
        ['成員', '@alex'],
        ['團隊', 'design'],
      ] as const) {
        await button('添加' + type).click()
        await expect(page.getByLabel('選擇授權' + type).locator('option')).toHaveCount(1)
        await button('添加' + type).click()
        const existing = page.getByLabel('變更 ' + label + ' 的角色')
        await existing.selectOption('read')
        await button('確認變更').click()
        await expect(existing).toHaveValue('read')
      }
    }
    await page.getByRole('link', { name: '返回儲存庫' }).click()
    await expect(access).toContainText(org ? '2' : '1')
    await page.getByRole('link', { name: '設定', exact: true }).click()
    await expect(page.getByRole('heading', { name: '設定', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: /添加成員|添加團隊|添加協作者/ })).toHaveCount(0)
    await expect(page.getByLabel('變更 @alex 的角色')).toHaveCount(0)
    const mode = page.getByLabel('定位政策', { exact: true })
    if (!org) {
      await expect(mode).toHaveCount(0)
      return
    }
    await mode.selectOption('geofence_required')
    const address = page.getByLabel('儲存庫地址')
    const radius = page.getByLabel('圍欄半徑（公尺）')
    const save = button('儲存定位政策')
    await address.fill('測試路 1 號')
    await radius.fill('80')
    await expect(save).toBeDisabled()
    await button('查詢地址').click()
    await expect(page.getByText('Google Maps · 測試路 1 號')).toBeVisible()
    await radius.fill('0')
    await expect(save).toBeDisabled()
    await radius.fill('80')
    await save.click()
    await expect(page.getByText('定位政策已儲存')).toBeVisible()
    expect(policy).toMatchObject({
      address: '測試路 1 號',
      latitude: 24,
      longitude: 120,
      radius: 80,
      mode: 'geofence_required',
    })
    await page.reload()
    await expect(radius).toHaveValue('80')
    await expect(address).toHaveValue('測試路 1 號')
    await address.fill('測試路 2 號')
    await expect(save).toBeDisabled()
  })
}

test('owner keeps a rejected repository name and refreshes the list only after success', async ({
  page,
}) => {
  let denied = true
  let saved = ''
  await page.route('**/api/identity', (route) => {
    const { action, operation: o } = route.request().postDataJSON()
    const send = (json: unknown) => route.fulfill({ json })
    if (action === 'current') return send({ userId: 'demo', handle: 'dev', providers: ['line'] })
    if (o?.op === 'owner')
      return send({
        kind: 'user',
        handle: 'dev',
        isSelf: true,
        canCreateRepository: true,
        projects: [],
        repos: saved ? [{ name: saved, permission: 'admin' }] : [],
      })
    if (
      o?.op === 'repository' &&
      o.action === 'create' &&
      o.kind === 'personal' &&
      o.ownerId === 'dev'
    ) {
      if (denied) return route.fulfill({ status: 403, json: { error: 'Denied' } })
      saved = o.name
      return send({})
    }
    if (o?.op === 'pins') return send({ pins: [] })
    return send({})
  })
  await page.goto('/dev?section=repos')
  const input = page.getByPlaceholder('新儲存庫名稱（如 core-api）')
  const save = page.getByRole('button', { name: '建立儲存庫', exact: true })
  await input.fill('launch')
  await save.click()
  await expect(page.getByText('操作失敗，請確認名稱格式及存取權限。')).toBeVisible()
  await expect(input).toHaveValue('launch')
  denied = false
  await save.click()
  await expect(page.getByRole('link', { name: /launch/ })).toHaveAttribute('href', '/dev/launch')
  await expect(input).toHaveValue('')
})
