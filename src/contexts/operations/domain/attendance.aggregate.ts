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
export function point(lat: number, lng: number) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180)
    throw Error('Coordinates')
  return { lat, lng }
}
export function fence(radius: number) {
  if (!Number.isFinite(radius) || radius <= 0) throw Error('Radius')
  return radius
}
type Point = ReturnType<typeof point>
export function assess(
  center: Point,
  radius: number,
  input: { lat?: number; lng?: number; accuracy?: number; captured?: number },
  now: number,
) {
  const coords = point(input.lat!, input.lng!)
  const accuracy = input.accuracy!,
    captured = input.captured!
  if (
    !Number.isFinite(accuracy) ||
    accuracy < 0 ||
    accuracy > 50 ||
    !Number.isSafeInteger(captured) ||
    captured > now ||
    now - captured > 60000
  )
    throw Error('Unreliable position')
  const rad = Math.PI / 180
  const h =
    Math.sin(((center.lat - coords.lat) * rad) / 2) ** 2 +
    Math.cos(center.lat * rad) *
      Math.cos(coords.lat * rad) *
      Math.sin(((center.lng - coords.lng) * rad) / 2) ** 2
  const distance = 12742000 * Math.asin(Math.sqrt(Math.min(1, h)))
  if (distance > fence(radius)) throw Error('Outside')
  return { ...coords, accuracy, captured, received: now, distance, source: 'browser' }
}
export type Site = Point & {
  id: string
  version: number
  name: string
  active: boolean
  radius: number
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
