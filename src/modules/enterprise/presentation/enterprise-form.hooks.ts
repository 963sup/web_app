export function formValue(form: HTMLFormElement, key: string) {
  const v = new FormData(form).get(key)
  return typeof v === 'string' ? v.trim() : ''
}
