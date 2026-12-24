import type { Site, assess } from './operations-work-location.aggregates'

export type State = 'off' | 'working' | 'resting' | 'moving'
const edges: Record<State, Partial<Record<string, State>>> = {
  off: { enter: 'working' },
  working: { leave: 'off', move: 'moving', pause: 'resting' },
  resting: { resume: 'working', leave: 'off' },
  moving: { abort: 'off', arrive: 'working' },
}
export function step(state: State, action: string, last: number, now: number) {
  const routes = edges[state]
  if (now < last || !Object.hasOwn(routes, action)) throw Error('Invalid transition')
  return routes[action]!
}
export type Visit = { job: string; repositoryId: string; destination: string; site: Site }
export type Duty = {
  id: string
  state: State
  at: number
  visit: Visit | null
  session: string
  movement: string
  sequence: number
}
export type Change = {
  id: string
  worker: string
  action: string
  at: number
  previousAt: number | null
  sourceJob: string
  targetJob: string
  sourceRepository: string
  targetRepository: string
  before: State
  state: State
  session: string
  movement: string
  origin: string
  destination: string
  location: Site | null
  evidence: ReturnType<typeof assess> | null
}
