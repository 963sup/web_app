export function safeSegment(value: string, label: string, maxLength: number) {
  const trimmed = value.trim()
  if (
    !trimmed ||
    trimmed !== value ||
    trimmed.length > maxLength ||
    trimmed.includes('/') ||
    trimmed.includes('\0')
  )
    throw new Error('Invalid ' + label)
  return trimmed
}

export async function sha256Hex(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
}

export function validTime(value: number, label: string) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error('Invalid ' + label)
  return value
}
