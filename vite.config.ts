import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { paraglideVitePlugin } from '@inlang/paraglide-js'
import { nitro } from 'nitro/vite'

export default defineConfig(async ({ command, mode }) => ({
  server:
    command === 'serve' && mode === 'ai'
      ? {
          hmr: false,
          watch: null,
          https: {
            cert: readFileSync(process.env.DEV_TLS_CERT || ''),
            key: readFileSync(process.env.DEV_TLS_KEY || ''),
          },
        }
      : {
          host: '0.0.0.0',
          port: 3000,
          allowedHosts: true as const,
        },
  resolve: { tsconfigPaths: true },
  plugins: [
    ...(command === 'serve' && process.env.TANSTACK_DEVTOOLS === '1'
      ? (await import('@tanstack/devtools-vite')).devtools()
      : []),
    paraglideVitePlugin({ project: './project.inlang' }),
    tailwindcss(),
    tanstackStart({
      server: { entry: 'interfaces/web/entry.server.ts' },
      router: { routesDirectory: 'interfaces/routes' },
    }),
    react(),
    ...(process.env.VERCEL ? [nitro({ preset: 'vercel' })] : []),
  ],
}))
