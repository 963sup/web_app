export const familyPattern = /^[A-Z]{1,30}$/
export const positionPattern = /^[A-Z]{1,30}[1-9]$/
export function parseJob(code: string) {
  if (!/^[A-Z]{1,30}[1-9]{2}$/.test(code)) throw Error('Invalid job code')
  return { family: code.slice(0, -2), position: code.slice(0, -1), grade: Number(code.at(-1)) }
}
export type CatalogEntry = {
  code: string
  name: string
  maxGrade: number
  active: boolean
  revision: number
}
export function availablePositions(catalog: ReadonlyArray<CatalogEntry>, family: string) {
  const families = new Set(catalog.filter((e) => e.active && !e.maxGrade).map((e) => e.code))
  return catalog.filter(
    (e) =>
      e.active &&
      e.maxGrade > 0 &&
      (family
        ? e.code.slice(0, -1) === family && families.has(family)
        : families.has(e.code.slice(0, -1))),
  )
}

// Fixed coordinates. A reference reads the displayed integer, while arithmetic
// within a cell stays rational until the final rounding step.
export const levels = Array.from({ length: 9 }, (_, i) => i + 1)
type Fraction = [bigint, bigint]
function expression(source: string, lookup: (name: string) => number): Fraction {
  const tokens = source.match(/[A-Z]+[0-9]*|[0-9]+(?:\.[0-9]+)?|\S/g) ?? []
  let i = 0
  function atom(): Fraction {
    const t = tokens[i++]
    if (!t) throw Error('公式不完整')
    if (t === '(') {
      const result = sum()
      if (tokens[i++] !== ')') throw Error('括號未配對')
      return result
    }
    if (/^[0-9]/.test(t))
      return [BigInt(t.replace('.', '')), 10n ** BigInt(t.split('.')[1]?.length ?? 0)]
    return [BigInt(lookup(t)), 1n]
  }
  function factor(): Fraction {
    const [a, b] = atom()
    if (tokens[i] === '%') {
      i++
      return [a, b * 100n]
    }
    if (tokens[i] !== '^') return [a, b]
    i++
    const n = tokens[i++]
    if (!/^[0-8]$/.test(n) || a.toString().length > 128 || b.toString().length > 128)
      throw Error('次方限 0 至 8，請簡化算式')
    return [a ** BigInt(n), b ** BigInt(n)]
  }
  function product(): Fraction {
    let [a, b] = factor()
    while (tokens[i] === '*' || tokens[i] === '/') {
      const divide = tokens[i++] === '/'
      const [c, d] = factor()
      if (divide && !c) throw Error('除數不可為零')
      a *= divide ? d : c
      b *= divide ? c : d
    }
    return [a, b]
  }
  function sum(): Fraction {
    let [a, b] = product()
    while (tokens[i] === '+' || tokens[i] === '-') {
      const add = tokens[i++] === '+'
      const [c, d] = product()
      a = a * d + (add ? c : -c) * b
      b *= d
    }
    return [a, b]
  }
  const result = sum()
  if (i !== tokens.length) throw Error('請檢查運算符號')
  return result
}

export function calculateGrid(
  family: string,
  base: number,
  rowBps: number,
  columnBps: number,
  overrides: ReadonlyArray<{ code: string; formula: string }> = [],
) {
  if (
    !familyPattern.test(family) ||
    !Number.isSafeInteger(base) ||
    base < 1 ||
    ![rowBps, columnBps].every((v) => Number.isSafeInteger(v) && v >= 0)
  )
    throw Error('請檢查基薪及增幅')
  const formulas = new Map<string, string>()
  if (!Array.isArray(overrides) || overrides.length > 81) throw Error('儲存格數量錯誤')
  for (const { code, formula } of overrides) {
    if (
      typeof code !== 'string' ||
      parseJob(code).family !== family ||
      formulas.has(code) ||
      typeof formula !== 'string' ||
      !formula.trim() ||
      formula.length > 120
    )
      throw Error('無效或重複的公式')
    formulas.set(code, formula.trim().toUpperCase())
  }
  const values = new Map<string, number>()
  const pending = new Set<string>()
  function read(code: string): number {
    const cached = values.get(code)
    if (cached !== undefined) return cached
    if (pending.has(code)) throw Error(code + ' 循環引用')
    if (!/^[A-Z]+[1-9]{2}$/.test(code) || code.slice(0, -2) !== family)
      throw Error('請引用同職系的儲存格')
    pending.add(code)
    const row = BigInt(code.slice(-2, -1)) - 1n,
      col = BigInt(code.slice(-1)) - 1n
    const unit = 10000n
    const formula = formulas.get(code)
    let [a, b]: Fraction = formula
      ? expression(formula.replace(/^=/, '').replaceAll('×', '*').replaceAll('÷', '/'), (name) =>
          name === 'BASE' ? base : read(name),
        )
      : [
          BigInt(base) * (unit + BigInt(rowBps)) ** row * (unit + BigInt(columnBps)) ** col,
          unit ** (row + col),
        ]
    if (b < 0n) {
      a = -a
      b = -b
    }
    const value = Number((a + b / 2n) / b)
    if (!Number.isSafeInteger(value) || value <= 0) throw Error(code + ' 須為正整數且不可超出範圍')
    pending.delete(code)
    values.set(code, value)
    return value
  }
  for (const code of formulas.keys()) read(code)
  // Nonnegative increases make the top tier an upper bound on every default cell.
  // If that cell is overridden, validate the remaining defaults explicitly.
  if (formulas.has(family + '99')) {
    for (const row of levels) for (const col of levels) read(family + row + col)
  } else read(family + '99')
  return read
}

export function checkDuties(primary: string, secondary: ReadonlyArray<string>) {
  const families = [primary, ...secondary].map((code) => parseJob(code).family)
  if (secondary.length > 2 || new Set(families).size !== families.length)
    throw Error('Invalid secondary assignments')
}

export function checkPromotion(before: string, after: string) {
  const from = parseJob(before),
    to = parseJob(after)
  if (
    from.family === to.family &&
    to.position > from.position &&
    (Number(to.position.at(-1)) !== Number(from.position.at(-1)) + 1 || to.grade !== 1)
  )
    throw Error('Promotion must start at grade one')
}
