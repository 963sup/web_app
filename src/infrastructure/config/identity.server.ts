export function required(name: string) {
  const value = process.env['WEB_APP_' + name]
  if (!value || value.trim() !== value) throw Error('Missing login configuration')
  return value
}

export function optional(name: string) {
  const value = process.env['WEB_APP_' + name]
  if (!value) return ''
  return value.trim()
}
