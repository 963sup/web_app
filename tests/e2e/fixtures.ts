import type { Page, Request, Route } from '@playwright/test'

type Handler = (
  body: ReturnType<Request['postDataJSON']>,
  send: (json: unknown) => Promise<void>,
  route: Route,
) => Promise<void> | void
export function identity(page: Page, handler: Handler) {
  return page.route('**/api/identity', (route) =>
    handler(route.request().postDataJSON(), (json) => route.fulfill({ json }), route),
  )
}

export function controls(page: Page) {
  const by =
    (role: Parameters<Page['getByRole']>[0]) =>
    (name: string | RegExp, exact = false) =>
      page.getByRole(role, { name, exact })
  return {
    button: by('button'),
    link: by('link'),
    heading: by('heading'),
    region: by('region'),
    searchbox: by('searchbox'),
    dialog: by('dialog'),
    navigation: by('navigation'),
  }
}
export function home(overrides: object = {}) {
  return {
    enterprises: [],
    organizations: [],
    personalRepos: [],
    personalProjects: [],
    sharedRepos: [],
    ...overrides,
  }
}
export function studio(overrides: object = {}) {
  return {
    kind: 'organization',
    org: 'studio',
    name: 'Studio',
    role: 'owner',
    canAdmin: true,
    repos: [],
    teams: [],
    projects: [],
    ...overrides,
  }
}
export function signedIn(page: Page, handle: Handler) {
  return identity(page, (body, send, route) => {
    if (body.action === 'current') return send({ userId: 'demo', providers: ['line'] })
    if (body.operation?.op === 'pins') return send({ pins: [] })
    return handle(body, send, route)
  })
}
export function settlement(
  timesheetId: string,
  label: string,
  amount: number,
  stage: 'review' | 'pay',
  day = 1,
) {
  const startAt = Date.UTC(2027, 0, day, 1)
  return {
    timesheetId,
    label,
    amount,
    startAt,
    endAt: startAt + 3600000,
    canDecide: stage === 'review',
    canPay: stage === 'pay',
  }
}
