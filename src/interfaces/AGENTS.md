# Context: Interfaces (`src/interfaces`)

## Purpose
Transport and UI boundary (`routes/`, `web/`, `messaging/`, `line/`, `telegram/`, `shadcn/`, `i18n/`, `styles/`) that parses inputs, composes server operations, and renders module `presentation/` views.

## Owns
- Channel boundaries: `web/` (HTTP, browser transport, Web server composition), `line/` & `telegram/` (webhook verification + Mini App adapters), `messaging/` (shared Bot coordination), `i18n/`, `styles/`, `shadcn/` (sole shared UI primitive directory), and `routes/` (sole multi-module UI composer).
- Registered trusted server composition grants in `architecture.config.mjs` (`serverScopes`).

## Decides
- Canonical client state homes: URL/drill-down in TanStack Router (`validateSearch`); remote session/workspace reads in TanStack Query (`*.query-options.ts` + `routes/-workspace.ts`, SSR-isolated `QueryClient` in `routes/__root.tsx`); sortable grids in TanStack Table v9; reactive multi-field forms in TanStack Form (1-field inline actions may use native `FormData`); input debouncing in TanStack Pacer; shortcuts in TanStack Hotkeys; untrusted rich text in `src/interfaces/shadcn/markdown.tsx` (`allowHtml={false}` + URL-scheme guard).
- Channel-specific input syntax, replies, group-slot coordination, and lazy SDK initialization via `login.client.ts` adapters.

## Consumes
- `src/modules/` strictly from `src/interfaces/routes/` (presentation composition) and registered trusted server entry points (`routes-only-modules` / `routes-only-presentation-reach`).
- Narrow composed server operations and `shadcn/` primitives.

## Invariants
- Keep business views, forms, hooks, and feature state in the owning module's `presentation/`; compose multiple modules directly inside `src/interfaces/routes/*.tsx`. Route-local `-*.tsx`/`-*.ts` helpers are strictly for module-free shell, router, and browser chrome (enforced by `presentation-only` in `.dependency-cruiser.mjs`).
- Validate form inputs client-side for immediate UX while rechecking permissions, pricing, and transitions in the owning server use case.
- Keep transaction assembly private to trusted composition boundaries with no global service locator.
- Extract shared channel input mapping only when actual callers share it.

## Rejected Transitions
- Importing `*.server.ts` or Admin SDKs into browser bundles (directly or transitively).
- Mirroring server data across multiple client stores or deriving authoritative permissions in UI code.
- Creating alternative primitive libraries, dispatch registries, or channel-specific business models merely to shorten files.

## Failure Semantics
- Render allowed actions strictly from server projections; treat denied or failed server operations explicitly without optimistic permission escalation.

## Verification
- `pnpm check:architecture`
- `pnpm test:e2e`
