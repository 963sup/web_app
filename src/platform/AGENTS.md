# Platform

Keep contracts provider-neutral. Modules import contract types only. Ports and implementations stay behind trusted wiring.

Create a fresh immutable request context per request. Require explicit authorization. Validate sessions in epoch milliseconds over [issuedAt, expiresAt). Append immutable audit entries in the same transaction as the change. Keep domain decisions with their owner.
