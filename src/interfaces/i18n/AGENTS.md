# Context: Interfaces — i18n (`src/interfaces/i18n`)

## Purpose
Paraglide localization boundary hosting compiled message modules under `generated/`.

## Owns
- Compiled localization outputs consumed by UI and messaging surfaces.

## Decides
- Compilation sync against `messages/` and locales declared in `project.inlang/`.

## Consumes
- Source catalogs in `messages/` at the repository root and `project.inlang/` config.

## Invariants
- Edit source keys exclusively in `messages/`.
- Check every locale defined in `project.inlang/` when adding or modifying keys.

## Rejected Transitions
- Hand-editing any file under `src/interfaces/i18n/generated/`.

## Failure Semantics
- Missing locale keys or stale compiled outputs fail `tests/unit/messages.test.ts` and typecheck/lint (which invoke `pnpm i18n:compile`).

## Verification
- `tests/unit/messages.test.ts`
- `pnpm i18n:compile` and `pnpm test`
