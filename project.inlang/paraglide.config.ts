import { defineConfig } from '@inlang/paraglide-js'

export default defineConfig({
  outputStructure: 'locale-modules',
  outdir: './src/interfaces/i18n/generated',
  strategy: ['cookie', 'preferredLanguage', 'baseLocale'],
  cookieName: 'APP_LOCALE',
  cookieSameSite: 'lax',
  cookieSecure: 'auto',
  emitTsDeclarations: true,
})
