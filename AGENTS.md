# web_app

Use the pinned Node and pnpm versions in package.json. Install with pnpm install --frozen-lockfile.
Run pnpm check before submitting changes and pnpm test:e2e for browser behavior.
Keep domain and application files directly under their context layer, without subdirectories.
Keep routes in src/interfaces/routes. Keep domain logic independent of UI and infrastructure.
Use the demo-web-app emulators for local Firebase work. Never commit credentials or emulator data.
Regenerate route and message outputs through the build. Do not edit generated files.

Read ARCHITECTURE.md before changing boundaries. Add contexts only for real business decisions.
Keep provider clients in infrastructure and assemble them lazily in src/composition/server/root.server.ts.
Never import Admin SDKs from routes or pass server services to browser code.
Use public contracts across contexts. Add a failing example for each new boundary or invariant.
For config, Firebase, or composition changes run pnpm firebase:exec 'pnpm test:integration'.
Keep emulator ports aligned with firebase.json. Never log credentials, tokens, user data or raw SDK errors.

Use architecture.config.mjs as the source of truth for paths, registered ownership and layer targets.
Read the applicable nested AGENTS.md. For policy changes update both accepted and rejected examples
in tests/contracts/architecture.test.mjs and run pnpm check:architecture before the full check.

## Default change workflow

1. Identify the user action, the facts it changes and who can reject it. Find that owner's existing
   use case, callers and tests before creating files. For a display change try a projection first.
2. Reuse operations across Web, LINE and Telegram. Add a port only for a real external capability.
   Prefer the existing provider and dependency set. Split a context only for independent decisions.
3. Trace affected imports and consumers with TypeScript references. Use Graphify or Repomix for
   unclear cross-module impact. For authorization, concurrency or replay risks first record the
   invariant and independent expected outcome, then exercise a counterexample with tests or Oracles.
4. Review the diff for duplicate decisions, mirrored UI state, unused contracts and premature shared
   abstractions. Remove superseded paths. Report behavior verified and residual risks.

Use the responsibility tree in ARCHITECTURE.md to place new work. Fixed areas require scoped
AGENTS.md guidance. Grow capabilities under their owner without parallel folders or forwarding files.

Choose the owner using the six areas in ARCHITECTURE.md. Use platform for provider-neutral runtime
mechanisms, contexts for policy and infrastructure for providers. Review src/platform/AGENTS.md
before changing request handling. Exercise denial, expiry and concurrent request isolation.

When a flow or cross-area import changes, review the three diagrams in ARCHITECTURE.md.
Trace calls separately from imports. Mark target wiring explicitly and verify implemented
edges against hand-written src imports. Check allowed edges against architecture.config.mjs
and .dependency-cruiser.mjs. Never add a dependency just to match a diagram.

Review new imports against the generated matrix. Change layer grants only in architecture.config.mjs.
Never edit the generated direction diagram or matrix by hand. Run pnpm architecture:sync after
reviewing a changed cross-area edge and commit the reviewed diff. Preserve independent negative cases.

For resource changes run the Operations oracles and emulator tests. Preserve repository IDs
across catalog writes. Verify personal assignments and repository summaries independently.
