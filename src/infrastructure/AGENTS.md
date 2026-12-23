# Infrastructure

Own provider connections and configuration. Keep business mappings in the owning outbound adapter.
Use explicit client or server suffixes. Never expose Admin credentials to browser code.
Keep emulator addresses aligned with firebase.json and exercise real operations in integration tests.

Choose an existing area from architecture.config.mjs and read its AGENTS.md before editing.
Keep modules flat inside that area. Inject configuration and cross-provider dependencies from composition.
Add an area only for a distinct technical responsibility. Register its runtime, allowed imports and SDKs,
write local guidance, then test a valid import and a rejected one. Run pnpm check:architecture.

Implement platform ports through type-only imports. Keep provider-specific data behind the adapter.
