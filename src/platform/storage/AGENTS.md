# Platform: Storage (`src/platform/storage`)

## Role

Provider-neutral controlled blob/attachment contract, port, and fail-closed security policy (`blob.contract.ts`, `blob.port.ts`, `policy.server.ts`).

## Rules

- Expose `BlobStore` and descriptor/grant types via `blob.contract.ts` (`import type` for contexts) and `blob.port.ts` (`import type` for `infrastructure/firebase/storage.server.ts`).
- Enforce canonical key construction (`buildBlobKey`), strict safe MIME allowlists, bounded byte sizes, exact SHA-256 hex digests, authenticated principals, and short-lived grant TTLs (`<= 15 min`) in `policy.server.ts`.
- Keep resource-level authorization (who can upload/read/delete an attachment) inside the owning business context before issuing a grant.

## Must Not

- Allow path traversal (`..`, slashes, control chars) or dangerous active browser MIME types (`text/html`, `image/svg+xml`, scripts, executables).
- Issue grants for anonymous principals or unbounded/expired TTLs.
- Import external SDKs, `infrastructure/`, `contexts/`, or peer platform capabilities other than `request/*.contract.ts`.

## Verification

- `tests/unit/platform-foundations.test.ts`
- `tests/oracles/platform-foundations.test.ts`
- Run `pnpm test` and `pnpm check:architecture`
