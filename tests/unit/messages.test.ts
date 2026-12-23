import { expect, test } from 'vitest'
import { title } from '../../src/interfaces/app/i18n/generated/messages.js'

test('localizes the home page', () => {
  expect(title({}, { locale: 'en' })).toBe('Development environment ready')
})
