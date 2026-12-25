---
name: backend-verification
description: Decides which evidence a backend change needs and records it honestly. Use before calling a medium or high-risk change in apps/backend, packages/contracts, packages/db or packages/auth finished, when choosing what to test, and whenever someone claims it is safe, race-free, idempotent, faster, compatible or production-ready. Low-risk changes need only the normal checks.
---

# Backend verification

`verification-before-completion` says to run the check before claiming the result. This skill says which check fits which claim here.

## 1. Always

```bash
pnpm -F @repo/backend lint && pnpm -F @repo/backend typecheck && pnpm -F @repo/backend test
pnpm -F @repo/backend build
pnpm check:push        # affected lint and types, then every unit test except mobile
pnpm format
```

Changed `contracts`, `db` or `auth`? Test those packages, and type-check `@repo/web` and `@repo/backend` too.

**Read the output for skips.** Database specs skip when PostgreSQL isn't reachable or has no schema, and still count as passed. A skipped spec is not evidence.

## 2. Match the claim

| Claim | Evidence | Not enough |
| --- | --- | --- |
| It works | A test through the service or route, with the failure cases | A mocked database returning what you told it to |
| Access is right | Actor by resource tests on real routes, and the other row unchanged | "It has a guard" |
| Clients keep working | The contract diff, both apps type-check, and the Dart model checked by hand | The new test passes |
| Holds for any input | A property test. Keep the seed and the smallest failing case | Three examples |
| Safe at the same time | Competing calls on real PostgreSQL, repeated; it fails without the lock | A transaction in the code |
| Safe to repeat | The same key twice, together, and with other input. Count rows and side effects | The same response twice |
| Survives a failure | The step after each write is made to fail, then retried | A `try`/`catch` |
| The migration is safe | Run on a throwaway copy with realistic rows; lock and time noted; old code on the new schema | The SQL was generated |
| It is faster | `backend-performance` report, before and after | One run, or a cheaper plan |
| It can be operated | The actual log line, trace or metric from a forced failure, with nothing sensitive in it | Logging was added |

Use [references/evidence-matrix.md](references/evidence-matrix.md) to pick what applies and to report it.

## 3. How to do it here

- **Real database, unit level**: `bindDbBackedTests` in `src/testing/db-ready.ts`. Use your own ids and delete your rows afterwards.
- **Real app**: `apps/backend/test/*.e2e-spec.ts` boot `createApplication()`, as production does. Run with `pnpm -F @repo/backend test:e2e` against a local database with both seeds (`testing-strategies` lists the setup).
- **Races**: `Promise.allSettled` with the real service, ten rounds or more. See `privilege-guards.spec.ts`.
- **Properties**: `fast-check` is installed in `packages/contracts` and `packages/e2e-web`. `packages/contracts/src/testing/` has the pattern, and covers every request schema. Adding it to another package needs approval. Good candidates: cursors that never skip or repeat, permission checks that never grant an unknown name, a state machine that never leaves its states, money that always adds up.
- **Telemetry**: `pnpm -F @repo/backend verify:telemetry`.

Local or throwaway databases only. Never seed, reset or migrate a shared one to make a test pass.

## 4. Check the test

Break the code on purpose and see the test fail. If it still passes, it tests nothing.

## 5. Report

For each claim: **passed**, **failed**, **skipped**, **blocked** or **not applicable**, with the command and the result. Name what you didn't check.

Say what was shown: "30 rounds of 5 simultaneous reservations, never more than stock". Don't write race-safe, secure, idempotent, zero-downtime, production-ready or OWASP-compliant; no test shows those.

References: [Jest](https://jestjs.io/docs/cli), [fast-check](https://fast-check.dev/docs/introduction/), [transaction isolation](https://www.postgresql.org/docs/16/transaction-iso.html).
