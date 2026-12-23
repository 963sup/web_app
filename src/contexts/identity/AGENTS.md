# Identity

An Account owns login methods. External identity equality uses provider, issuer and subject.
Never infer ownership from email or name. Only active owners may read or add bindings.
Reject foreign claims, proof reuse and removal of the final login. Account and unique index
must commit together. Session state belongs to platform. No public suspension or unlink API.
Verify with tests/oracles/identity.test.ts and tests/integration/identity.test.ts.
