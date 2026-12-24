# Interfaces: i18n (`src/interfaces/app/i18n`)

## Role

Paraglide localization boundary housing compiled message modules under `generated/`.

## Rules

- Edit source message catalogs exclusively in `messages/` at the repository root.
- Regenerate compiled outputs with `pnpm i18n:compile` (or `pnpm build`).
- Check every supported locale defined in `project.inlang/` whenever adding or editing keys.

## Must Not

- Hand-edit any file under `src/interfaces/app/i18n/generated/`.

## Verification

- `tests/unit/messages.test.ts`
- Run `pnpm i18n:compile` and `pnpm test`
