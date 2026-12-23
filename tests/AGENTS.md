# Verification

Use unit tests for decisions, integration for emulators, contracts for boundaries, oracles for independent invariants and e2e for browser journeys.
Run governance fixtures in temporary directories and clean them up. Pair rejected cases with legal controls.
Use demo data only. Never relax a rule to make a fixture pass.

Group related cases one level by capability when needed. Never import one test suite from another.
E2E tests exercise public behavior. Keep emulator setup and direct persistence assertions in integration.
