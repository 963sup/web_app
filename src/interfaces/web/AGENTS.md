# Interfaces: Web

Own HTTP and browser transport. `provider.server.ts` selects verified providers; `identity`, `session`, `governance`, `workspace` and `notifications` server files compose explicit use cases under the registered dependency policy. Keep transaction helpers private, business decisions in modules, and browser code isolated from server implementations.

Verify with `pnpm check` and Firebase integration / Playwright E2E tests.
