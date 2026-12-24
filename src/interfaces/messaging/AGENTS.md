# Interfaces: Messaging

Shared LINE and Telegram command coordination. `bot-command.server.ts` is pure syntax and help text; `bot.server.ts` composes command execution and replies; `bot-account.server.ts` composes account lookup and attendance. Keep authorization decisions in resource owners, receipt writes atomic with mutations, and webhook verification in the owning channel. Only registered dependencies are allowed.

Verify with `pnpm check` and Firebase integration tests.
