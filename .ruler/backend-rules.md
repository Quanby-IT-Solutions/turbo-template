---
description: NestJS backend conventions for apps/backend
globs: ["apps/backend/**/*.ts"]
alwaysApply: false
---

# NestJS backend rules

- **Enforced** — Contract handlers and explicit access markers: `contract-first/no-raw-routes` and `access-marker/require-access-marker` in `tooling/eslint/`.
- **Enforced** — Generated access and input checks for v1 procedures: `apps/backend/test/contract-access.e2e-spec.ts`.
- **Enforced** — Validated environment reads: `no-restricted-properties`, `no-restricted-imports`, and `tooling/eslint/env-access.test.mjs`. Boot key parity is checked by `apps/backend/src/config/boot-env.spec.ts`.
- **Enforced** — Contract and spec layout for feature modules: `apps/web/test/architecture.test.ts` and its known-gaps allowlist.
- **Not enforceable** — Put versioned features under `src/modules/v1/`. `common/` holds reusable Nest modules, `shared/` holds guards, decorators, pipes and interceptors, and `utils/` holds framework-independent code. Ownership and the right boundary depend on the feature.
- **Not enforceable** — Use Nest suffixes such as `.service.ts`, `.guard.ts`, `.filter.ts`, and `.spec.ts`. Keep unit specs near their source and integration tests under `apps/backend/test/`. The architecture test covers only its defined module checks.
- **Not enforceable** — Inside `db.transaction`, use only the `tx` handle, and make no network calls. Another `db` call takes a second pooled connection outside the transaction.
- **Not enforceable** — Run no migration, seed, reset or load test against a shared database without approval, and write no claim such as race-safe or faster without the evidence in `backend-verification`.
- **Not enforceable** — Follow the NestJS skill and generated module for DI, global providers, session handling, and consuming the public DB schema. Wiring choices depend on the behavior.
