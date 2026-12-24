import { defineConfig } from '@inlang/paraglide-js'

export default defineConfig({
  outdir: './src/interfaces/i18n/generated',
  strategy: ['cookie', 'preferredLanguage', 'baseLocale'],
  cookieName: 'APP_LOCALE',
  cookieSameSite: 'lax',
  cookieSecure: 'auto',
  emitTsDeclarations: true,
})
