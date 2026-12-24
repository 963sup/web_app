# Interfaces (`src/interfaces`)

## Role

Transport and UI boundary (`routes/`, `app/`) that parses inputs, invokes composed server operations, and composes module `presentation/` views across Web, LINE MINI App, and Telegram Mini App.

## Rules

- Keep TanStack file routes flat under `routes/`; compose multiple modules' `presentation/` views here via props and slots.
- Delegate all business decisions and authorization to server use cases through narrow composed operations; render allowed actions from returned projections.
- Validate form inputs for immediate user feedback, while rechecking permissions, pricing, and state transitions in the owning server use case.
- Place state in its canonical home: URL state in TanStack Router, remote data in TanStack Query, drafts in Form, local interaction in React state, shared transient UI state in Store, and DB only for real local collections.
- Keep single-module views in module `presentation/`; compose cross-module layouts in route-local `-*.tsx` helpers; keep module hooks in module `presentation/` and cross-module route coordination in route-local `-*.ts` helpers; initialize platform SDKs lazily via channel-specific `login.client.ts` adapters.
- Do not create a global UI primitive directory; place used module UI in its owning presentation layer.

## Must Not

- Import server-only modules (`*.server.ts`) or Admin SDKs into browser bundles (directly or transitively).
- Mirror server data across multiple client stores or derive authoritative role permissions in UI code.
- Import `src/modules/` from anywhere in `src/interfaces/` outside `src/interfaces/routes/` (`routes-only-modules` / `routes-only-presentation-reach`).

## Verification

- `pnpm check:architecture`
- `pnpm test:e2e`

## Target channel boundaries

- `i18n/` and `styles/` are shared; `routes/` composes module presentation.
- `web/` owns HTTP entry and browser transport; `line/` and `telegram/` own their webhook, messaging and mini-app adapters.
- Extract module-owned logic before retiring `app/`; do not create empty placeholder directories or duplicate channel-neutral business logic.
