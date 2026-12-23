# web_app

Use the pinned Node and pnpm versions in package.json. Install with pnpm install --frozen-lockfile.
Run pnpm check before submitting changes and pnpm test:e2e for browser behavior.
Keep routes in src/interfaces/routes. Keep domain logic independent of UI and infrastructure.
Use the demo-web-app emulators for local Firebase work. Never commit credentials or emulator data.
Regenerate route and message outputs through the build. Do not edit generated files.

Read ARCHITECTURE.md before changing boundaries. Add contexts only for real business decisions.
Keep provider clients in infrastructure and assemble them lazily in src/composition/root.server.ts.
Never import Admin SDKs from routes or pass server services to browser code.
Use public contracts across contexts. Add a failing example for each new boundary or invariant.
For config, Firebase, or composition changes run pnpm firebase:exec 'pnpm test:integration'.
Keep emulator ports aligned with firebase.json. Never log credentials, tokens, user data or raw SDK errors.

Use architecture.config.mjs as the source of truth for paths, registered ownership and layer targets.
Read the applicable nested AGENTS.md. For policy changes update both accepted and rejected examples
in tests/contracts/architecture.test.mjs and run pnpm check:architecture before the full check.
