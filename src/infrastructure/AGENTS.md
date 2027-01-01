# Provider adapters

- Keep Firebase Web, LIFF and Mini App bridges client-only. Admin SDKs, credentials, bot clients, verification and AI provider selection stay server-only. Mock AI must never fall back to external calls.
- Inject configuration and logging sinks. Log only allowlisted structured fields. Redact credentials, personal data and provider payloads before reporting errors.
- Keep business collections, authorization and durable receipts in the owning module. Define cache scope, TTL and failure behavior explicitly. Never rely on cache state for critical writes.
