import { controls, home, identity, settlement, signedIn, studio } from './fixtures'
import { expect, test } from '@playwright/test'

const roleSettings = {
  revision: 0,
  base: 'none',
  effective: 'none',
  max: 'write',
  limits: [],
  grants: [],
  members: [],
  teams: [],
  review: [],
  readIssues: true,
}

test('organization workforce uses existing transport and hides owner actions from members', async ({
  page,
}) => {
  const ui = controls(page)

  let owner = true,
    submitted = false
  const catalog = [
    ['ENG', '工程部'],
    ['HSE', '工安部'],
  ].flatMap(([code, name]) => [
    { code, name, active: true, revision: 1, maxGrade: 0 },
    ...Array.from({ length: 9 }, (_, i) => ({
      code: code + (i + 1),
      name: '技師',
      active: true,
      revision: 0,
      maxGrade: 9,
    })),
  ])
  await identity(page, async ({ action, operation }, send) => {
    if (operation?.op === 'pins') return send({ pins: [] })
    if (action === 'current') return send({ userId: 'demo', providers: ['line'] })
    if (operation?.op === 'positions')
      return send({
        canManage: owner,
        catalog,
        teams: [],

        assignments: [],
        departments: [],
      })
    if (action === 'workspace')
      return send(
        studio({
          role: owner ? 'owner' : 'member',
          canAdmin: owner,
          payroll: owner,
          salaries: owner,
        }),
      )
    if (action === 'manage' && operation?.op === 'roleSettings') return send(roleSettings)
    expect(action).toBe('workforce')
    if (operation.action === 'view')
      return send({
        activeLocationPolicy: null,
        attendance: null,
        settlementRows: [],
        approvedTimesheets: [],
        members: [
          {
            id: 'member',
            label: '小明',
            job: { title: '技師', jobCode: 'ENG11' },
          },
        ],
        catalog,
        policy: {
          id: 'p',
          requestedBy: 'boss',
          previous: '',
          bases: [
            { family: 'ENG', positionBps: 2500, gradeBps: 500, base: 20 },
            { family: 'HSE', positionBps: 2500, gradeBps: 500, base: 30 },
          ],
          rates: [{ jobCode: 'ENG11', rate: 20 }],
        },
        pay: [{ accountId: 'member', assignmentId: 'job', rate: 20, jobCode: 'ENG11' }],
        pendingPolicies: [
          {
            id: 'pending',
            requestedBy: 'second',
            previous: 'p',
            bases: [
              { family: 'ENG', positionBps: 2500, gradeBps: 500, base: 18 },
              { family: 'HSE', positionBps: 2500, gradeBps: 500, base: 30 },
            ],
            rates: [{ jobCode: 'ENG11', rate: 18 }],
          },
        ],
      })
    if (operation.action === 'decidePolicy') {
      expect(operation).toMatchObject({
        id: 'pending',
        status: 'approved',
        consent: 'A12',
        reason: 'confirmed',
        review: [{ accountId: 'member', rate: 20, assignmentId: 'job' }],
      })
      return send({ id: 'pending' })
    }
    expect(operation).toEqual({
      action: 'proposePolicy',
      previous: 'p',
      organizationId: 'studio',
      bases: [
        {
          family: 'ENG',
          positionBps: 2500,
          gradeBps: 500,
          base: 21,
          allowSecondary: false,
          secondaryBps: 0,
        },
        {
          family: 'HSE',
          positionBps: 3500,
          gradeBps: 500,
          base: 30,
          allowSecondary: true,
          secondaryBps: 3500,
        },
      ],
    })
    submitted = true
    return send({ id: 'proposal-1' })
  })
  await page.goto('/studio')
  await ui.link(/^組織設定/).click()
  await ui.button('預設權限').click()
  await expect(page.getByLabel('成員預設儲存庫權限')).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: '關閉', exact: true }).click()
  await ui.link('返回空間總覽').click()
  await expect(ui.link(/^薪資帶/)).toHaveCount(0)
  await ui.link(/^團隊、成員/).click()
  await ui.link(/^編制/).click()
  await expect(ui.button(/^ENG[1-9]{2} ·/)).toHaveCount(81)
  await ui.button(/^ENG32 ·/).click()
  const fx = page.getByLabel('ENG32 公式')
  await ui.button(/^ENG32 ·/).click()
  const inline = page.getByLabel('ENG32 行內公式')
  await inline.fill('68000')
  await inline.press('Enter')
  await expect(fx).toHaveValue('68000')
  await page.getByRole('tab', { name: /工安部/ }).click()
  await expect(ui.button(/^HSE[1-9]{2} ·/)).toHaveCount(81)
  await expect(page.getByLabel('HSE 基薪')).toHaveValue('30')
  await expect(page.getByLabel('兼任係數')).toBeDisabled()
  await page.getByLabel('可兼任').selectOption('yes')
  await page.getByLabel('兼任係數').selectOption('3500')
  await page.getByLabel('職位增幅 (%)').fill('35')
  await page.getByRole('tab', { name: /工程部/ }).click()
  await ui.button(/^ENG32 ·/).click()
  await expect(page.getByLabel('職位增幅 (%)')).toHaveValue('25')
  await expect(fx).toHaveValue('68000')
  await ui.button(/^ENG32 ·/).click()
  await inline.fill('70000')
  await inline.press('Escape')
  await expect(fx).toHaveValue('68000')
  await fx.fill('=ENG32')
  await expect(page.getByRole('alert')).toContainText('循環引用')
  await expect(ui.button('提出薪資政策')).toBeDisabled()
  await fx.fill('=ENG11 * 2')
  await expect(ui.button(/^ENG32 ·/)).toContainText('40')
  await ui.button('還原', true).click()
  await page.getByLabel('ENG 基薪').fill('21')
  await ui.button('提出薪資政策').click()
  await expect(page.getByText(/薪資政策已送審/)).toBeVisible()
  await expect(page.getByLabel('審核理由')).toHaveCount(0)
  await ui.link('前往薪酬審核政策').click()
  await expect(page.getByText(/差額 -2/)).toBeVisible()
  await page.getByLabel('審核理由').fill('confirmed')
  await ui.button('確認並立即生效').click()
  await expect(page.getByText('請填寫降薪同意紀錄編號。')).toBeVisible()
  await page.getByPlaceholder('同意紀錄編號').fill('A12')
  await ui.button('確認並立即生效').click()
  await expect(page.getByText('審核完成。')).toBeVisible()
  await ui.link('返回空間總覽').click()
  await ui.link(/^薪酬/).click()
  await page.getByLabel('成員', { exact: true }).selectOption('member')
  await expect(page.getByText('技師 · ENG11')).toBeVisible()
  await expect(page.getByLabel('職等', { exact: true })).toHaveCount(0)
  await expect(page.getByLabel(/每小時費率/)).toHaveCount(0)
  expect(submitted).toBe(true)
  owner = false
  await page.goto('/studio?section=compensation')
  await expect(page.getByRole('alert')).toContainText('沒有查看薪酬的權限')
  await expect(page.getByLabel('成員', { exact: true })).toHaveCount(0)
  await page.goto('/studio?section=positions')
  await page.reload()
  await expect(ui.button('薪資矩陣')).toHaveCount(0)
  await expect(page.getByRole('heading', { name: '編制', level: 1 })).toBeVisible()
  await expect(ui.button(/提出薪資政策|確認並立即生效|建立職等/)).toHaveCount(0)
  await ui.link('返回空間總覽').click()
  await expect(page.getByRole('heading', { name: 'Studio', level: 1 })).toBeVisible()
  await expect(ui.link(/^薪資帶/)).toHaveCount(0)
  await expect(ui.link(/^組織設定/)).toHaveCount(0)
  await page.goto('/studio?section=settings')
  await expect(page.getByRole('alert')).toContainText('僅組織管理員')
  await expect(ui.button('預設權限')).toHaveCount(0)
  await expect(page.getByLabel('成員預設儲存庫權限')).toHaveCount(0)
  await ui.link('返回空間總覽').click()
  await ui.link(/^出勤/).click()
  await expect(ui.button('上班打卡')).toBeVisible()
})

test('settlement uses selected approved timesheet and never asks for an internal ID', async ({
  page,
}) => {
  const ui = controls(page)

  await identity(page, async ({ action, operation }, send) => {
    if (operation?.op === 'pins') return send({ pins: [] })
    if (action === 'current') return send({ userId: 'demo', providers: ['line'] })
    if (action === 'workspace') return send(studio({ payroll: true, salaries: true }))
    if (operation.action === 'payrollView')
      return send({
        settlementRows: [
          settlement('review', '@chen', 3200, 'review'),
          settlement('payment', '@kai', 4800, 'pay'),
        ],
        approvedTimesheets: [{ id: 'sheet-1', label: '@member', startAt: 1000, endAt: 2000 }],
      })
    expect(operation).toEqual({
      action: 'proposeSettlement',
      organizationId: 'studio',
      timesheetId: 'sheet-1',
    })
    return send({ id: 'sheet-1' })
  })
  await page.goto('/studio')
  await ui.link(/^結算/).click()
  await expect(ui.button('審核結算')).toBeVisible()
  await ui.button('待付 · 1').click()
  await ui.button('付款結算').click()
  await expect(page.getByRole('dialog')).toContainText('@kai · 4800')
  await ui.button('取消', true).click()
  await ui.button('可提出 · 1').click()
  await ui.button('提出結算', true).click()
  await expect(page.getByRole('dialog')).toContainText('@member')
  await ui.button('確認提出結算').click()
  await expect(page.getByText('提出結算完成')).toBeVisible()
})

test('owner selects one discussion source and a member opens its existing discussions', async ({
  page,
}) => {
  const ui = controls(page)

  await page.setViewportSize({ width: 360, height: 780 })
  let source = '',
    owner = true
  await signedIn(page, ({ action, operation: o }, send) => {
    if (action === 'manage' && o?.op === 'roleSettings') return send(roleSettings)
    if (action === 'manage') {
      expect(o).toEqual({ op: 'discussionSource', org: 'studio', target: 'app' })
      source = o.target
      return send({ org: 'studio' })
    }
    if (o?.op === 'discussion')
      return send({
        repositoryId: 'r',
        items: [],
        canCreate: true,
        nextLocked: null,
        canModerate: false,
        archived: false,
      })
    return send(
      studio({
        role: owner ? 'owner' : 'member',
        canAdmin: owner,
        payroll: owner,
        salaries: owner,
        repos: [{ name: 'app', permission: owner ? 'admin' : 'read' }],
        discussionSource: source,
      }),
    )
  })
  await page.goto('/studio')
  const link = ui.link('組織討論區')
  await ui.link(/^組織設定/).click()
  const select = page.getByLabel('組織討論來源')
  await expect(select).toHaveCount(0)
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(select).toHaveValue('')
  await select.selectOption('app')
  await expect(select).toHaveValue('app')
  await page.setViewportSize({ width: 360, height: 780 })
  await expect(select).toHaveCount(0)
  await ui.link('返回空間總覽').click()
  await expect(link).toHaveAttribute('href', '/studio/app/discussions')
  owner = false
  await page.reload()
  await link.click()
  await expect(page).toHaveURL(/\/studio\/app\/discussions$/)
  await expect(ui.heading('討論', true)).toBeVisible()
})

test('member follows an organization, opens a new discussion in Explore and unfollows', async ({
  page,
}) => {
  const ui = controls(page)

  await page.setViewportSize({ width: 360, height: 780 })
  let following = false
  await signedIn(page, ({ operation: o }, send) => {
    if (o?.op === 'owner')
      return send(
        studio({
          role: 'member',
          canAdmin: false,
          following,
          discussionSource: 'app',
          repos: [{ name: 'app', permission: 'read' }],
        }),
      )
    if (o?.op === 'followOrganization') {
      expect(o.org).toBe('studio')
      following = o.active
      return send({ following })
    }
    if (o?.op === 'activityFeed')
      return send({
        items: following
          ? [
              {
                kind: 'discussion',
                owner: 'studio',
                name: 'app',
                title: 'Launch',
                number: 3,
                createdAt: 2,
              },
            ]
          : [],
      })
    if (o?.op === 'home') return send(home())
    if (o?.op === 'discussion')
      return send({
        discussion: {
          id: 'd',
          author: 'demo',
          authorLabel: 'Demo',
          title: 'Launch',
          body: 'Topic body',
          number: 3,
          category: 'general',
          createdAt: 2,
          locked: false,
          answerCommentId: null,
        },
        canComment: true,
        comments: [],
      })
    return send({ items: [] })
  })
  const toggle = (name: string) => page.getByRole('button', { name, exact: true })
  await page.goto('/studio')
  await toggle('追蹤').click()
  await expect(toggle('追蹤中')).toBeVisible()
  await page.goto('/explore')
  await ui.link(/Launch/).click()
  await expect(page).toHaveURL(/\/studio\/app\/discussions\/3$/)
  await expect(page.getByText('Topic body')).toBeVisible()
  await page.goto('/studio')
  await toggle('追蹤中').click()
  await expect(toggle('追蹤')).toBeVisible()
  await page.goto('/explore')
  await expect(page.getByText('尚無可見的追蹤動態')).toBeVisible()
})

test('team members own assignments and the grid derives active headcount', async ({ page }) => {
  const ui = controls(page)

  const familyRevision = 1,
    gradeRank = 9
  let revision = 0
  let familyName = '工程',
    gradeRevision = 0,
    title = '平台工程師'
  const team = 'platform'
  let offline = true
  let family = false

  const catalog = () =>
    family
      ? [
          { code: 'ENG', name: familyName, revision: familyRevision, maxGrade: 0, active: true },
          ...Array.from({ length: 9 }, (_, i) => ({
            code: 'ENG' + (i + 1),
            name: i === 2 ? title : 'ENG' + (i + 1),
            maxGrade: gradeRank,
            revision: gradeRevision,
            active: true,
          })),
        ]
      : []
  await identity(page, async ({ action, operation }, reply, route) => {
    if (action === 'current') return reply({ userId: 'demo', providers: ['line'] })
    if (operation?.op === 'pins') return reply({ pins: [] })
    if (operation?.op === 'team')
      return reply({
        canDelete: false,
        canManage: true,
        candidates: [],
        roster: [
          {
            team,
            userId: 'person',
            role: 'member',
            label: '小明',
            roleAction: 'promote',
            canDrop: true,
          },
        ],
      })
    if (operation?.op === 'members')
      return reply([
        {
          org: 'studio',
          userId: 'person',
          role: 'member',
          label: '小明',
          roleAction: null,
          canRemove: false,
        },
      ])
    if (operation?.op === 'positions') {
      if (operation.action === 'history')
        return reply([
          {
            label: '小明',
            title,
            team,
            familyName,
            jobCode: 'ENG32',
            start: 1000,
            end: 0,
            reason: '首次指派',
          },
        ])
      if (operation.action === 'saveEntry' || operation.action === 'configureTeam') {
        if (operation.code === 'ENG') {
          expect(operation).toMatchObject({
            code: 'ENG',
            name: '研發',
            team: 'platform',
            action: 'configureTeam',
          })
          familyName = operation.name
          family = true
          return reply({ revision: familyRevision })
        }
        expect(operation).toMatchObject({ code: 'ENG3', revision: gradeRevision, maxGrade: 9 })
        title = operation.name
        return reply({ revision: ++gradeRevision })
      }
      if (operation.action === 'list')
        return reply({
          canManage: true,
          catalog: catalog(),
          policyId: 'policy',
          quotes: [
            { jobCode: 'ENG32', rate: 65625 },
            { jobCode: 'ENG31', rate: 62500 },
          ],
          departments: family ? [{ team, code: 'ENG' }] : [],
          assignments:
            revision === 1 || revision === 2 || revision === 4
              ? [
                  {
                    user: 'person',
                    team: revision === 4 ? 'ops' : team,
                    id: 'job' + revision,
                    jobCode: revision === 4 ? 'OPS32' : revision === 1 ? 'ENG32' : 'ENG31',
                    title,
                    label: '小明',
                  },
                ]
              : [],
          previousRates: [{ user: 'person', rate: revision === 1 ? 65625 : 0 }],
          teams: family ? [] : ['platform'],
        })
      expect(operation).toMatchObject({ user: 'person', team })
      if (revision === 4) {
        expect(operation).toMatchObject({
          action: 'transfer',
          assignmentId: 'job4',
          jobCode: 'ENG32',
          reason: '轉任',
        })
        revision = 1
        return reply({ revision: 5 })
      }
      if (operation.action === 'assign') {
        expect(operation).toMatchObject({
          jobCode: 'ENG32',
          quote: { previousRate: 0, rate: 65625 },
        })
        if (offline) {
          offline = false
          return route.abort()
        }
      } else if (operation.action === 'transfer')
        expect(operation).toMatchObject({
          assignmentId: 'job1',
          jobCode: 'ENG31',
          quote: { previousRate: 65625, rate: 62500, consent: 'HR-01' },
        })
      else expect(operation).toMatchObject({ action: 'end', assignmentId: 'job2', reason: '離任' })
      return reply({ revision: ++revision })
    }
    if (action === 'workforce')
      return reply({
        activeLocationPolicy: null,
        attendance: null,
        settlementRows: [],
        approvedTimesheets: [],
        members: [],
        catalog: catalog(),
        policy: {
          id: 'policy',
          requestedBy: 'boss',
          previous: '',
          bases: [{ family: 'ENG', positionBps: 2500, gradeBps: 500, base: 40000 }],
          rates: [{ jobCode: 'ENG32', rate: 65625 }],
        },
      })
    return reply(
      studio({
        payroll: true,
        salaries: true,
        teams: [
          {
            team: 'platform',
            parent: '',
            role: null,
            owner: true,
            ...(family ? { code: 'ENG', name: familyName } : {}),
          },
        ],
      }),
    )
  })
  await page.goto('/studio?section=teams')
  await ui.link(/啟用編制/).click()

  await expect(ui.heading('為 platform 啟用編制')).toBeVisible()
  await expect(page.getByRole('combobox', { name: '組織團隊' })).toHaveCount(0)
  await page.getByLabel('編制名稱').fill('研發')
  await page.getByLabel('職位代碼前綴').fill('eng')
  await ui.button('啟用編制').click()
  await ui.button('編輯 ENG3 職稱').click()
  await page.getByRole('textbox', { name: 'ENG3' }).fill('軟體工程師')
  await ui.button('儲存職稱').click()
  await expect(ui.button('編輯 ENG3 職稱')).toContainText('軟體工程師')
  await page.setViewportSize({ width: 390, height: 844 })
  await ui.button(/^ENG32 ·/).click()
  await expect(ui.button(/^ENG32 ·/)).toContainText('65,625')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await expect(button('新增名額')).toHaveCount(0)
  await ui.link(/團隊成員與任職/).click()
  await button('指派主職').click()
  await expect(page.getByLabel('任職成員')).toHaveCount(0)
  await expect(page.getByLabel('目標職位')).toHaveValue('ENG3')
  await expect(page.getByLabel('目標職等')).toHaveValue('ENG32')
  await button('確認').click()
  await expect(page.getByRole('alert')).toContainText('操作未確認')
  await expect(page.getByLabel('目標職等')).toHaveValue('ENG32')
  await button('確認').click()
  await expect(page.getByText('軟體工程師 · ENG32', { exact: true })).toBeVisible()
  await expect(button('移出')).toBeDisabled()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  )
  await page.goto('/studio?section=positions')
  await ui.button('ENG32 · 1 人').click()
  await expect(page.getByText('小明', { exact: true })).toBeVisible()
  await ui.link(/團隊成員與任職/).click()
  await button('歷任紀錄').click()
  await expect(page.getByText(/未結案 首次指派/)).toBeVisible()
  await page.keyboard.press('Escape')
  await button('調職調等').click()
  await page.getByLabel('目標職等').selectOption('ENG31')
  await page.getByLabel('降薪同意紀錄編號').fill('discarded')
  await page.getByLabel('目標職等').selectOption('ENG32')
  await expect(page.getByLabel('降薪同意紀錄編號')).toHaveCount(0)
  await page.getByLabel('目標職等').selectOption('ENG31')
  await expect(page.getByLabel('降薪同意紀錄編號')).toHaveValue('')
  await expect(page.getByText(/差額 -3125/)).toBeVisible()
  await page.getByLabel('異動原因').fill('調等')
  await button('確認').click()
  expect(revision).toBe(1)
  await page.getByLabel('降薪同意紀錄編號').fill('HR-01')
  await button('確認').click()
  await expect(page.getByText('軟體工程師 · ENG31', { exact: true })).toBeVisible()
  await button('結束任職').click()
  await page.getByLabel('結束原因').fill('離任')
  await button('確認卸任').click()
  await expect(button('移出')).toBeEnabled()
  await page.goto('/studio?section=positions')
  await expect(button('ENG31 · 0 人')).toBeVisible()
  await expect(button('ENG32 · 0 人')).toBeVisible()
  revision = 4
  await button('ENG32 · 0 人').click()
  await ui.link(/團隊成員與任職/).click()
  await button('調入此團隊').click()
  await page.getByLabel('異動原因').fill('轉任')
  await button('確認調入 platform · ENG32').click()
  await expect(button('移出')).toBeDisabled()
  await expect(page.getByText('軟體工程師 · ENG32', { exact: true })).toBeVisible()
})

test('members can see colleagues sharing a grade but cannot appoint or see pay', async ({
  page,
}) => {
  const ui = controls(page)

  await identity(page, async ({ action, operation }, reply) => {
    if (action === 'current') return reply({ userId: 'member', providers: ['line'] })
    if (operation?.op === 'pins') return reply({ pins: [] })
    if (operation?.op === 'team')
      return reply({
        canDelete: false,
        canManage: false,
        candidates: [],
        roster: [
          {
            team: 'eng',
            role: 'member',
            label: '小明',
            roleAction: null,
            userId: 'a',
            canDrop: false,
          },
        ],
      })
    if (operation?.op === 'positions')
      return reply({
        canManage: false,

        teams: [],
        departments: [{ team: 'eng', code: 'ENG' }],
        catalog: [
          { code: 'ENG', name: '工程', maxGrade: 0, revision: 1, active: true },
          { code: 'ENG3', name: '工程師', maxGrade: 9, revision: 1, active: true },
        ],
        assignments: ['小明', '小華'].map((label, i) => ({
          label,
          id: String(i),
          team: 'eng',
          user: i ? 'b' : 'a',
          jobCode: 'ENG32',
          title: '工程師',
        })),
      })
    return reply(studio({ role: 'member', canAdmin: false }))
  })
  await page.goto('/studio?section=positions')
  await ui.button('ENG32 · 2 人').click()
  await expect(page.getByText('小華', { exact: true })).toBeVisible()
  await expect(page.getByLabel('ENG32 公式')).toHaveCount(0)
  await ui.link(/團隊成員與任職/).click()
  await expect(page.getByText('工程師 · ENG32')).toBeVisible()
  await expect(ui.button(/指派主職|調入此團隊|調職調等|結束任職|歷任紀錄/)).toHaveCount(0)
})

test('team schedule, leave review and automatic mobile time records', async ({ page }) => {
  const ui = controls(page)

  await page.setViewportSize({ width: 320, height: 800 })
  const today = Date.now()
  let reviewed = false
  const calls: Array<Record<string, unknown>> = []
  const window = { startAt: 1719907200123, endAt: 1719910800123 }
  await signedIn(page, async ({ action, operation }, send) => {
    if (operation?.op === 'approvalQueue')
      return send({
        approvals: [
          ...(reviewed ? [] : [{ org: 'studio', section: 'leave', count: 2 }]),
          { org: 'studio', section: 'settlement', count: 1 },
        ],
      })
    const approvals = reviewed ? [] : [{ org: 'studio', section: 'leave', count: 1 }]
    if (operation?.op === 'notification') return send({ items: [], unreadCount: 0, approvals })
    if (operation?.op === 'home') return send(home({ approvals }))
    if (action === 'workspace') return send(studio({ payroll: true, salaries: true }))
    if (operation?.action === 'timeView')
      return send({
        members:
          operation.section === 'scheduling'
            ? [{ accountId: 'staff', team: 'eng', label: '@member' }]
            : [],
        rows:
          operation.section === 'scheduling'
            ? ['eng', 'ops'].map((detail, i) => ({
                detail,
                id: detail,
                label: '@staff',
                startAt: today,
                endAt: today + 3600000,
                status: i ? 'away' : 'planned',
                canDecide: false,
                canCancel: true,
                canCorrect: false,
              }))
            : operation.section === 'leave' && !reviewed
              ? [
                  {
                    ...window,
                    id: 'l',
                    label: '@member',
                    detail: '特休 · 有薪',
                    status: 'pending',
                    canCancel: false,
                    canCorrect: false,
                    canDecide: true,
                  },
                ].concat([
                  {
                    ...window,
                    id: 'other',
                    label: '@second',
                    detail: '事假',
                    status: 'pending',
                    canCancel: false,
                    canCorrect: false,
                    canDecide: true,
                  },
                ])
              : operation.section === 'timesheet'
                ? [
                    {
                      ...window,
                      id: 'work',
                      label: '本人',
                      detail: '出勤',
                      status: 'approved',
                      canCancel: false,
                      canCorrect: false,
                      canDecide: false,
                    },
                    {
                      ...window,
                      id: 'miss',
                      label: '本人',
                      detail: '缺少打卡',
                      status: 'missing',
                      canCancel: false,
                      canCorrect: true,
                      canDecide: false,
                    },
                  ]
                : [],
      })
    if (operation?.action === 'decideLeave') reviewed = true
    calls.push(operation)
    return send({ id: 'ok' })
  })
  await page.goto('/studio?section=scheduling')
  await expect(page.getByText('週班表 · 2 班')).toBeVisible()
  const conflictDay = ui.button(/有假期衝突/).first()
  await conflictDay.click()
  await expect(conflictDay).toHaveAttribute('aria-pressed', 'true')
  await ui.button('全部日期').click()
  await expect(ui.heading('全部日期 · 2 班')).toBeVisible()
  await ui.button('週檢視').click()
  await expect(conflictDay).toHaveAttribute('aria-pressed', 'false')
  await conflictDay.click()
  await ui.button('假期衝突 · 1').click()
  await expect(conflictDay).toHaveAttribute('aria-pressed', 'false')
  await expect(ui.heading('假期衝突 · 1 班')).toBeVisible()
  await expect(page.getByText('@staff · eng')).toHaveCount(0)
  await expect(page.getByText('@staff · ops')).toBeVisible()
  await ui.button('取消排班', true).click()
  await ui.button('保留班次').click()
  expect(calls).toEqual([])
  await ui.button('下週').click()
  await ui.button('本週').click()
  await page.getByLabel('團隊', { exact: true }).selectOption('eng')
  await expect(page.getByText('週班表 · 1 班')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await ui.button(/安排班次/).click()
  await page.getByLabel('團隊與成員').selectOption({ label: 'eng · @member' })
  await page.getByLabel('開始', { exact: true }).fill('2035-07-01T09:00')
  await page.getByLabel('結束', { exact: true }).fill('2035-07-01T18:00')
  await ui.button('新增排班').click()
  await expect(page.getByText('已更新', { exact: true })).toBeVisible()
  expect(calls.pop()).toMatchObject({ action: 'planShift', accountId: 'staff', team: 'eng' })
  await page.goto('/studio?section=leave')
  await expect(page.getByLabel('假別')).toBeVisible()
  await expect(page.getByLabel('審核理由')).toHaveCount(0)
  await page.getByLabel('假別').fill('特休')
  await page.getByLabel('給薪方式').selectOption('yes')
  await page.getByLabel('開始', { exact: true }).fill('2035-07-01T18:00')
  await page.getByLabel('結束', { exact: true }).fill('2035-07-01T09:00')
  await ui.button('送出請假').click()
  await expect(page.getByLabel('結束', { exact: true })).toBeFocused()
  await ui.button(/待我審批/).click()
  await page.getByLabel('審核理由').fill('確認時段')
  await page.getByLabel('審核理由').press('Enter')
  await ui.button('下一筆').click()
  await expect(page.getByLabel('選擇待審申請')).toHaveValue('other')
  await expect(page.getByLabel('審核理由')).toHaveValue('')
  await ui.button('上一筆').click()
  await expect(page.getByLabel('審核理由')).toHaveValue('確認時段')
  expect(calls).toEqual([])
  await ui.button('申請與紀錄').click()
  await expect(page.getByLabel('假別')).toHaveValue('特休')
  await expect(page.getByLabel('給薪方式')).toHaveValue('yes')
  await ui.button('8 小時', true).click()
  await expect(ui.button('8 小時', true)).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByLabel('結束', { exact: true })).toHaveValue('2035-07-02T02:00')
  await expect(page.getByText(/· 8 小時/)).toBeVisible()
  await ui.button('送出請假').click()
  await expect(page.getByText('請假申請已送出，等待審核。')).toBeVisible()
  expect(calls.pop()).toMatchObject({ action: 'requestLeave', category: '特休', paid: true })
  await ui.button(/待我審批/).click()
  await expect(page.getByLabel('審核理由')).toHaveValue('確認時段')
  await page.goto('/')
  await ui.link(/請假審批/).click()
  await expect(page.getByLabel('審核理由')).toBeVisible()
  await expect(page.getByLabel('假別')).toHaveCount(0)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/notifications')
  await expect(ui.region('待我處理')).toHaveCount(1)
  await ui.link(/請假審批/).click()
  await expect(page).toHaveURL(/review=true/)
  await page.reload()
  await page.getByLabel('審核理由').fill('確認')
  await ui.button('核准', true).click()
  await expect(page.getByText('已核准請假申請。', { exact: true })).toBeVisible()
  expect(calls.pop()).toMatchObject({ action: 'decideLeave', status: 'approved', id: 'l' })
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByText('本組織目前沒有待審的請假申請。')).toBeVisible()
  await expect(ui.link(/結算審批與付款/)).toBeVisible()
  await expect(ui.link('返回收件匣')).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/notifications/)
  await expect(page.getByText('目前沒有通知。')).toBeVisible()
  await expect(ui.region('待我處理')).toHaveCount(0)
  await page.goto('/studio?section=timesheet')
  await expect(page.getByText('本人 · 出勤')).toBeVisible()
  await expect(page.getByText('已核准', { exact: true })).toBeVisible()
  await expect(page.locator('input[type=datetime-local]')).toHaveCount(0)
  await expect(ui.button('送出工時')).toHaveCount(0)
  await page.getByLabel('補登理由').fill('忘記打卡')
  await page.getByLabel('補登理由').press('Enter')
  expect(calls).toEqual([])
  await ui.button('申請補登整班').press('Enter')
  await expect(page.getByText('補登申請已送出，等待審核。', { exact: true })).toBeVisible()
  expect(calls.pop()).toEqual({
    action: 'requestCorrection',
    id: 'miss',
    reason: '忘記打卡',
    organizationId: 'studio',
  })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
