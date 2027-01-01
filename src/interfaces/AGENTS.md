# Entry points

- Compose module views in routes. Keep business forms and state in module presentation. Use Router for navigable state, Query for remote data and shared shadcn controls for UI.
- Keep server wiring private. Verify LINE signatures and Telegram webhook credentials before dispatch. Mini Apps delegate to their own client bridge. Reuse Web commands and authorization checks.
- Separate loading, empty, denied, conflict and uncertain outcomes. Preserve drafts on conflicts. Never show invented counts or raw IDs as labels.
- Keep Markdown HTML disabled and guard URL schemes. Edit translations in `messages/` and check every locale.
- Verify keyboard, desktop and mobile separately. Check target-platform evidence before claiming GitHub Mobile parity.
