export async function line() {
  const liffId = import.meta.env.VITE_LIFF_ID
  if (!liffId) throw Error('Missing configuration')
  const { default: liff } = await import('@line/liff')
  await liff.init({ liffId })
  if (!liff.isLoggedIn()) {
    liff.login()
    return null
  }
  return liff.getIDToken()
}
