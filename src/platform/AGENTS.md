# Platform

Own provider-independent mechanisms shared across entries. Keep decisions and stored business facts in contexts.
Use *.contract.ts for public data, *.port.ts for required capabilities and *.server.ts for private runtime code.
Expose no SDKs, global mutable request state, service registries or cross-context data access.
Register a new capability only with a concrete consumer, a dependency direction and accepted and rejected tests.
