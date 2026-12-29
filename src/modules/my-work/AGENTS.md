# Context: My Work (`src/modules/my-work`)

## Registry

- **Purpose**: Aggregate user-centric cross-repository issues and discussions for My Work views
- **Owns**: `work-feed-view` (read model projection only; no owned persistent collections)
- **Decides**: `work-feed`
- **Consumes**: `collaboration/repository-access.ports`, `issues/issue-access.ports`, `discussions/discussion-access.ports`, `identity/directory.ports`

## Data Ownership

- None. `my-work` owns no Firestore collections and stores no duplicated Issue/Discussion state.

## Vocabulary & Invariants

- Cross-repository queries execute in one server request; never iterate per repository from the client.
- Accessible repositories are resolved once via `collaboration/repository-access.ports` (`AccessibleRepositories`), then passed as an allowlist into `issues/issue-access.ports` or `discussions/discussion-access.ports`.
- Domain filtering rules (`state`, `scope`, `label`, `category`, `answered`, `locked`, `author`, `assignee`, `search`, `sort`, pagination) remain strictly inside `issues` and `discussions`; `my-work` only enriches repository/user labels and returns feed DTOs.
- User labels are resolved with per-request deduplication via `identity/directory.ports`.
- If a user filters by an unauthorized or unknown repository key, fail closed with an empty feed (never fall back to all repositories).

## Rejected Transitions

- Importing internal aggregates, stores, or outbound adapters from `collaboration`, `issues`, `discussions`, or `identity`.
- Duplicating Issue or Discussion business filtering rules inside `my-work`.
- Serving a repository directory interstitial for My Work Issues or Discussions.

## Verification

- `tests/oracles/my-work.test.ts`
- Run `npm test`
