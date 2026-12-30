import { expect, test } from 'vitest'
import { ai_preview, title } from '../../src/interfaces/i18n/generated/messages.js'

test('localizes the home page', () => {
  expect(title({}, { locale: 'en' })).toBe('Development environment ready')
})

test('draft preview labels are available in both supported locales', () => {
  expect(ai_preview({}, { locale: 'en' })).toBe('Draft prompt')
  expect(ai_preview({}, { locale: 'zh-TW' })).toBe('產生草稿')
})
