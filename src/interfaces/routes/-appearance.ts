import { useSyncExternalStore } from 'react'

const desktopQuery = '(min-width: 48rem)'
function subscribeDesktop(listener: () => void) {
  const media = window.matchMedia(desktopQuery)
  media.addEventListener('change', listener)
  return () => media.removeEventListener('change', listener)
}
export function useDesktop() {
  return useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia(desktopQuery).matches,
    () => false,
  )
}

const event = 'appearance-change'
const key = 'workspace.appearance'
function subscribe(listener: () => void) {
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  media.addEventListener('change', listener)
  window.addEventListener(event, listener)
  window.addEventListener('storage', listener)
  return () => {
    media.removeEventListener('change', listener)
    window.removeEventListener(event, listener)
    window.removeEventListener('storage', listener)
  }
}
function snapshot() {
  let stored = ''
  try {
    stored = localStorage.getItem(key) ?? ''
  } catch {
    return 'dark'
  }
  return stored + (window.matchMedia('(prefers-color-scheme: dark)').matches ? ':osDark' : '')
}
export function useAppearance() {
  const value = useSyncExternalStore(subscribe, snapshot, () => 'dark')
  const [theme, motion] = value.split(':')
  const mode = theme === 'system' || theme === 'light' ? theme : 'dark'
  const reduced = motion === 'reduce'
  const dark = mode === 'dark' || (mode === 'system' && value.endsWith(':osDark'))
  return {
    mode,
    reduced,
    dark,
    update: (next: string, reduce: boolean) => {
      localStorage.setItem(key, next + (reduce ? ':reduce' : ''))
      window.dispatchEvent(new Event(event))
    },
  }
}
