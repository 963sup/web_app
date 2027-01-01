# Tests

- Unit tests run offline with explicit inputs. Oracles derive expectations independently and cover both sides of each boundary.
- Pair accepted and rejected contract examples. Keep architecture and matrix checks runnable under Node.
- Before integration writes, verify the demo-web-app project and emulator hosts. Isolate test data and clean up. Exercise races, revocation and replay.
- Playwright checks observable behavior and DOM state. Verify desktop and mobile separately. Report any mocked services or missing coverage.
