# Context: Interfaces — Routes (`src/interfaces/routes`)

## Purpose
Flat TanStack Router file-based route definitions (`__root.tsx`, `index.tsx`, `$owner.$repo.*.tsx`) coordinating loaders, global shell, and multi-module presentation composition.

## Owns
- Route tree files, root `AppShell` (`-shell.tsx` mounted once by `__root.tsx`), and `PageLayout` (breadcrumbs and page states only).
- Router-ignored, module-free chrome helpers (`-shell.tsx`, `-workspace.ts`, `-appearance.ts`).

## Decides
- Route param/search parsing, loader coordination, and which module `presentation/` views compose on each route.

## Consumes
- Module `presentation/` views (sole cross-module UI composer), narrow server loaders/actions, and `shadcn/` controls.

## Invariants
- Keep route filenames flat and TanStack Router compliant.
- Root route mounts exactly one responsive `AppShell`; mobile bottom navigation and desktop sidebar share destinations with safe-area CSS.
- `-*.tsx` and `-*.ts` helpers must not import modules, server code, or route definitions.

## Rejected Transitions
- Inlining forms, feature state (`useState`/`useReducer`/`useMutation`/`useInfiniteQuery`/`useForm`), browser storage, or business UI blocks in routes; all business UI belongs in `src/modules/<module>/presentation/` (enforced across routes by `routeUiRule` in `scripts/check-structure.mjs`; only `__root.tsx`, `-shell.tsx`, and `-appearance.ts` are exempt for router/shell/theme chrome).
- Creating `-ui/`, `interfaces/components/`, or `interfaces/hooks/`.
- Adding duplicate global navigation or channel-specific shells.
- Importing Firebase Admin SDKs, private transaction assembly, or request-context constructors directly.

## Failure Semantics
- Loaders surface explicit page error/unauthorized states inside `PageLayout` without swallowing errors into fake empty states.

## Verification
- `pnpm build`, `pnpm check:architecture`, and `pnpm test:e2e`
