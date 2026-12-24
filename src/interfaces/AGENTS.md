# Interfaces (`src/interfaces`)

## Role

Transport and UI boundary (`routes/`, channel directories and shared Messaging) that parses inputs, invokes composed server operations, and composes module `presentation/` views across Web, LINE MINI App, and Telegram Mini App.

## Rules

- Keep TanStack file routes flat under `routes/`; compose multiple modules' `presentation/` views here via props and slots.
- Delegate all business decisions and authorization to server use cases through narrow composed operations; render allowed actions from returned projections.
- Validate form inputs for immediate user feedback, while rechecking permissions, pricing, and state transitions in the owning server use case.
- Place state in its canonical home: URL state in TanStack Router, remote data in TanStack Query, drafts in Form, local interaction in React state, shared transient UI state in Store, and DB only for real local collections.
- Keep single-module views in module `presentation/`; compose cross-module layouts in route-local `-*.tsx` helpers; keep module hooks in module `presentation/` and cross-module route coordination in route-local `-*.ts` helpers; initialize platform SDKs lazily via channel-specific `login.client.ts` adapters.
- MUST use shadcn for UI primitives; the sole shared UI primitive directory is `src/interfaces/shadcn/`. Business views remain in their owning presentation layer. Do not create alternative primitive libraries or hand-build controls available in shadcn.

- Keep channel syntax, replies, group-slot coordination and cross-module transactions here. Delegate single-module operations to existing owner use cases or inbound adapters; extract shared input mapping only when actual callers share it. Do not add dispatch registries or channel-specific business models merely to shorten files.

## Must Not

- Import server-only modules (`*.server.ts`) or Admin SDKs into browser bundles (directly or transitively).
- Mirror server data across multiple client stores or derive authoritative role permissions in UI code.
- Import `src/modules/` from anywhere in `src/interfaces/` outside `src/interfaces/routes/` and registered trusted server entry points (`routes-only-modules` / `routes-only-presentation-reach`).

## Verification

- `pnpm check:architecture`
- `pnpm test:e2e`

## Channel boundaries

- `web/` owns HTTP, browser transport and registered Web use-case composition.
- `line/` and `telegram/` own webhook verification and mini-app adapters; `messaging/` shares Bot parsing and execution coordination.
- `i18n/` and `styles/` are shared. `routes/` alone composes module presentation.
- Register trusted server entry points and explicit dependencies in `architecture.config.mjs`; keep transaction assembly private to the use case and business rules in modules. No global service locator.
