# Interfaces: Web

Own HTTP and browser transport. `provider.server.ts` selects verified providers; `identity`, `session`, `governance`, `workspace`, `activity`, and `notifications` server files compose explicit use cases under the registered dependency policy. Keep transaction helpers private, business decisions in modules, browser code isolated from server implementations, and `identity-login.ts` / `workspace-api.ts` as pure transport wrappers whose caching and invalidation live in TanStack Query.

Verify with `pnpm check` and Firebase integration / Playwright E2E tests.
