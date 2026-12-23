# server

Bind request handlers to narrow use cases in *.server.ts. Keep the raw root private to composition. Supply trusted identity per request and cache only process-safe clients.

Call authorizeRequest only after resolving a trusted server snapshot, clock and policy.
Expose narrow operations to interfaces. Never accept a policy or principal from the client.
