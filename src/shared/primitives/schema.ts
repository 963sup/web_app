export type Check<T> = (value: unknown) => value is T
type Fields = { [key: string]: Check<unknown> }
export type Value<T> = T extends Check<infer V> ? V : never
type OptionalKeys<T extends Fields> = {
  [K in keyof T]: undefined extends Value<T[K]> ? K : never
}[keyof T]
type Data<T extends Fields> = { [K in Exclude<keyof T, OptionalKeys<T>>]: Value<T[K]> } & {
  [K in OptionalKeys<T>]?: Value<T[K]>
}

export const text: Check<string> = (v): v is string => typeof v === 'string'
export const numeric: Check<number> = (v): v is number =>
  typeof v === 'number' && Number.isFinite(v)
export const flag: Check<boolean> = (v): v is boolean => typeof v === 'boolean'
export const nil: Check<null> = (v): v is null => v === null
export function one<const T extends ReadonlyArray<string | number>>(
  ...values: T
): Check<T[number]> {
  return (v): v is T[number] => values.some((x) => x === v)
}
export function either<const T extends ReadonlyArray<Check<unknown>>>(
  ...checks: T
): Check<Value<T[number]>> {
  return (v): v is Value<T[number]> => checks.some((check) => check(v))
}
export function optional<T>(check: Check<T>): Check<T | undefined> {
  return (v): v is T | undefined => v === undefined || check(v)
}
export function list<T>(check: Check<T>): Check<Array<T>> {
  return (v): v is Array<T> => Array.isArray(v) && v.every(check)
}
export function readonlyList<T>(check: Check<T>): Check<ReadonlyArray<T>> {
  return list(check)
}
export function object(v: unknown): v is { [key: string]: unknown } {
  return (
    typeof v === 'object' &&
    v !== null &&
    !Array.isArray(v) &&
    Object.getPrototypeOf(v) === Object.prototype
  )
}
export function dictionary<T>(check: Check<T>): Check<Record<string, T>> {
  return (v): v is Record<string, T> => object(v) && Object.values(v).every(check)
}
export function shape<T extends Fields>(fields: T, exact = false): Check<Data<T>> {
  const entries = Object.entries(fields)
  return (v): v is Data<T> =>
    object(v) &&
    (!exact || Object.keys(v).every((k) => Object.hasOwn(fields, k))) &&
    entries.every(([k, check]) => check(v[k]))
}

export function endpoint<T extends Fields, TResponse>(fields: T, response: Check<TResponse>) {
  return { request: shape(fields, true), response }
}

export type Commands<T, TScope extends string, TActions extends keyof T = keyof T> = {
  [K in TActions]: T[K] extends { request: Check<infer Body> }
    ? { action: K } & Omit<Body, TScope>
    : never
}[TActions]

type Input<
  TRegistry,
  TOp extends keyof TRegistry,
  TAction extends keyof TRegistry[TOp],
> = TRegistry[TOp][TAction] extends {
  request: Check<infer Body>
}
  ? { op: TOp } & (TAction extends '' ? { action?: never } : { action: TAction }) & Body
  : never

type Variants<TRegistry, TOp extends keyof TRegistry> = {
  [TAction in keyof TRegistry[TOp]]: Input<TRegistry, TOp, TAction>
}[keyof TRegistry[TOp]]
type Keys<T> = T extends unknown ? keyof T : never
type Exclusive<T, TKeys extends PropertyKey = Keys<T>> = T extends unknown
  ? T & Partial<Record<Exclude<TKeys, keyof T>, never>>
  : never
export type Requests<TRegistry> = {
  [TOp in keyof TRegistry]: Exclusive<Variants<TRegistry, TOp>>
}[keyof TRegistry]
