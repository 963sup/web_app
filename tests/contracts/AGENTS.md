# contracts

Test consumer-visible contracts with *.test.ts or *.test.tsx. The architecture.test.mjs Node suite runs separately under pnpm check:architecture. Use isolated fixtures and verify both exit statuses.

matrix.test.mjs exercises every layer pair using the real dependency-cruiser CLI.
Keep the positive and negative controls independent of the rule compiler. Include a representative
source and target for each new layer. Mutations belong in isolated fixtures only.
