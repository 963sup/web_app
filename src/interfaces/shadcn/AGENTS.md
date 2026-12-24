# shadcn UI primitives

- Sole shared UI primitive directory. Add components with `pnpm exec shadcn add <component>`.
- Keep primitives business-neutral, client-safe and flat. No imports from business modules, routes or server code.
- Compose business views in module presentation or routes.
- Verify with `pnpm check:architecture`.
