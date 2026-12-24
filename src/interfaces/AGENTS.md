# Interfaces (`src/interfaces`)

## Role

Transport and UI boundary (`routes/`, `app/`, `features/`, `components/`, `hooks/`) that parses inputs, invokes composed server operations, and renders projections across Web, LINE MINI App, and Telegram Mini App.

## Rules

- Keep TanStack file routes flat under `routes/`; compose sibling features in routes rather than linking features directly.
- Delegate all business decisions and authorization to server use cases through narrow composed operations; render allowed actions from returned projections.
- Validate form inputs for immediate user feedback, while rechecking permissions, pricing, and state transitions in the owning server use case.
- Place state in its canonical home: URL state in TanStack Router, remote data in TanStack Query, drafts in Form, local interaction in React state, shared transient UI state in Store, and DB only for real local collections.
- Reuse responsive features across platforms and initialize platform SDKs lazily only where needed.
- Follow `components.json` aliases for shadcn/ui components.

## Must Not

- Import server-only modules (`*.server.ts`) or Admin SDKs into browser bundles (directly or transitively).
- Mirror server data across multiple client stores or derive authoritative role permissions in UI code.
- Introduce feature dependencies into `app/`, `components/`, or `hooks/`.
- Import `src/modules/` from anywhere in `src/interfaces/` outside `src/interfaces/routes/` (`routes-only-modules` / `routes-only-presentation-reach`).

## Verification

- `pnpm check:architecture`
- `pnpm test:e2e`
