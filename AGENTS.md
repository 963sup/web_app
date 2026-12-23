# web_app

Use the pinned Node and pnpm versions in package.json. Install with pnpm install --frozen-lockfile.
Run pnpm check before submitting changes and pnpm test:e2e for browser behavior.
Keep routes in src/interfaces/routes. Keep domain logic independent of UI and infrastructure.
Use the demo-web-app emulators for local Firebase work. Never commit credentials or emulator data.
Regenerate route and message outputs through the build. Do not edit generated files.
