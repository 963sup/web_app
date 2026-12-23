export function telegram() {
  const params = new URLSearchParams(location.hash.slice(1))
  return params.get('tgWebAppData')
}
