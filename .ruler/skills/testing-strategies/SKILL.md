---
name: testing-strategies
description: Testing patterns for this Turborepo monorepo. Use when writing unit tests, E2E tests, creating test data factories, mocking dependencies, or configuring Jest. Triggers on tasks involving test files, spec files, coverage, assertions, test utilities, or test configuration.
frameworks:
  - jest
  - nestjs
  - supertest
  - vitest
  - playwright
languages:
  - typescript
category: testing
updated: 2026-12-25
---

# Testing Strategies

How tests are written here. For which evidence a backend change needs, see `backend-verification`.

## Quick Reference

| Layer | Framework | Config | Command |
|-------|-----------|--------|---------|
| Backend unit | Jest + ts-jest | `apps/backend/package.json` (jest key) | `pnpm --filter @repo/backend test` |
| Backend E2E | Jest (ESM) + supertest | `apps/backend/test/jest-e2e.json` | `pnpm --filter @repo/backend test:e2e` |
| Backend coverage | Jest | — | `pnpm --filter @repo/backend test:cov` |
| Web / contracts / auth unit | Vitest | root `vitest.config.ts` (projects) | `pnpm test` / `pnpm test:cov` |
| Web E2E | Playwright (`@repo/e2e-web`) | `packages/e2e-web/playwright.config.ts` | `pnpm test:e2e:web` |
| Mobile | flutter_test | `apps/mobile/test/` | `flutter test` |

Web, contracts, and auth testing is **live**, not future. The root `vitest.config.ts` orchestrates three projects — `apps/web`, `packages/contracts`, `packages/auth` — and `pnpm test` / `pnpm test:cov` fan out through Turbo. `packages/db` and `packages/observability` each have their **own standalone `vitest.config.ts`** (not registered in the root projects) that Turbo runs via their per-package `test`/`test:cov` scripts. `@repo/e2e-web` holds the Playwright suite (`pnpm test:e2e:web`, report via `pnpm show-report:e2e:web`).

The CI quality gate enforces `test:cov` (unit) plus Playwright e2e — see the `ci-cd-pipelines` skill. Coverage floors below are enforced there.

## Backend Unit Testing

### File Location & Naming

Unit test files live next to the source file:
```
modules/v1/examples/todos/
├── todos.controller.ts
├── todos.controller.spec.ts    ← unit test
├── todos.service.ts
└── todos.service.spec.ts       ← unit test
```

### Jest Configuration (from package.json)

```json
{
  "jest": {
    "rootDir": "src",
    "testRegex": ".*\\.spec\\.ts$",
    "transform": {
      "^.+\\.(t|j)s$": ["ts-jest", { "tsconfig": "tsconfig.spec.json" }]
    },
    "collectCoverageFrom": ["**/*.(t|j)s"],
    "coverageDirectory": "../coverage",
    "coverageThreshold": {
      "global": { "lines": 25, "functions": 20, "branches": 20, "statements": 25 }
    },
    "testEnvironment": "node",
    "moduleNameMapper": {
      "^@repo/db/(.*)$": "<rootDir>/../../../packages/db/src/$1",
      "^@repo/auth/(.*)$": "<rootDir>/../../../packages/auth/src/$1",
      "^@repo/contracts$": "<rootDir>/../../../packages/contracts/src",
      "^@repo/observability$": "<rootDir>/../../../packages/observability/src/index.ts",
      "^@/(.*)$": "<rootDir>/$1",
      "^(\\.{1,2}/.*)\\.js$": "$1"
    },
    "setupFiles": ["<rootDir>/../jest.setup.ts"]
  }
}
```

Key points:
- `moduleNameMapper` maps `@/` to `src/`, resolves the `@repo/*` workspace packages (including `@repo/observability`) to their `src`, and strips the `.js` extension ESM specifiers carry.
- Example modules count toward coverage like product code.
- `setupFiles` loads `../jest.setup.ts`.

### Test Data Factory Pattern

Create reusable factory functions for test data:

```typescript
import type { V1Outputs } from "@repo/contracts"

type TodoOutput = V1Outputs["example"]["todo"]["get"]

function createMockTodo(overrides?: Partial<TodoOutput>): TodoOutput {
  return {
    id: 1,
    title: "Test Todo",
    completed: false,
    authorId: "user-123",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  }
}
```

**Rules:**
- Use `V1Outputs` from contract types for type-safe test data
- Accept `Partial<T>` overrides for flexible customization
- Provide sensible defaults for all fields

### Mocking the database, for logic only

There is no `DB` provider to override: services import the `db` singleton. The live models are
`todos.service.spec.ts` and the generator's `turbo/generators/templates/service.spec.ts.hbs`.

Copy one of those files, not a snippet. Four mocks belong together, and leaving one out fails at
load: `@repo/db/schema` (the real one calls `defineRelations` from `drizzle-orm`), `@orpc/server`
(ESM, while unit tests load CommonJS), `drizzle-orm` and `@/common/database/database.client`. The
`drizzle-orm` mock turns filters into plain data, so a test can assert the exact `where`:

```typescript
expect(where).toHaveBeenCalledWith({
  and: [{ eq: ["todos.id", 7] }, { eq: ["todos.authorId", AUTHOR] }],
})
```

A mocked database says nothing about constraints, locks, transactions or real SQL.

### Tests against real PostgreSQL

For ownership, constraints, locks and transactions, use the real database. `bindDbBackedTests`
probes it once, and skips with a message when it is missing or has no schema:

```typescript
const dbTests = bindDbBackedTests({ label: "orders", relations: ["users", "orders"], database: db })
const itDb = dbTests.itDb
beforeAll(() => dbTests.probe())

itDb("never sells the last item twice", async () => {
  for (let round = 0; round < 10; round++) {
    await resetStock(1)
    const results = await Promise.allSettled([service.reserve(a), service.reserve(b)])
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1)
    expect(await stock()).toBe(0)
  }
})
```

Use ids of your own and clean up. **A skip still counts as a pass**, so read the output. Models:
`todos-ownership.spec.ts`, `idempotency.spec.ts` and `privilege-guards.spec.ts`, which explains why
one round is not enough.

### Property tests

`fast-check` is installed in `packages/contracts` and `packages/e2e-web`.
`packages/contracts/src/testing/request-schemas.test.ts` already feeds generated input to every
request schema. For anything else see `property-based-testing`. When one fails, fast-check prints
the seed and path: pass them to `fc.assert` to repeat it, then keep the smallest case as an example.

### Mocking the Redis-backed Throttler

`AppModule` wires `ThrottlerModule` to `@nest-lab/throttler-storage-redis` (backed by `ioredis`) and injects `REDIS_CLIENT`. Booting `AppModule` in a test without a Redis connection will try to connect, so either override the Redis provider / storage or mock the modules:

```typescript
jest.mock("@nest-lab/throttler-storage-redis", () => ({
  ThrottlerStorageRedisService: jest.fn().mockImplementation(() => ({})),
}))
jest.mock("ioredis", () => jest.fn().mockImplementation(() => ({ on: jest.fn(), quit: jest.fn() })))
```

The throttler degrades fail-open (no Redis → in-memory), so unit tests of a single service usually just provide the service under test and skip the module entirely.

## Backend E2E Testing

### Configuration (`test/jest-e2e.json`) — ESM

E2E runs under Node's ESM VM loader. The runner is `cross-env NODE_OPTIONS=--experimental-vm-modules jest --config ./test/jest-e2e.json`.

```json
{
  "moduleFileExtensions": ["js", "json", "ts"],
  "rootDir": ".",
  "testEnvironment": "node",
  "testRegex": ".e2e-spec.ts$",
  "transform": {
    "^.+\\.(t|j)s$": ["ts-jest", { "tsconfig": "<rootDir>/../tsconfig.spec.json", "useESM": true }]
  },
  "extensionsToTreatAsEsm": [".ts"],
  "moduleNameMapper": {
    "^@repo/db$": "<rootDir>/../../../packages/db/src",
    "^@repo/db/(.*)$": "<rootDir>/../../../packages/db/src/$1",
    "^@repo/auth/(.*)$": "<rootDir>/../../../packages/auth/src/$1",
    "^@repo/contracts$": "<rootDir>/../../../packages/contracts/src",
    "^@repo/observability$": "<rootDir>/../../../packages/observability/src/index.ts",
    "^@/(.*)$": "<rootDir>/../src/$1",
    "^(\\.{1,2}/.*)\\.js$": "$1"
  },
  "setupFiles": ["<rootDir>/setup-env.ts"]
}
```

`useESM: true` + `extensionsToTreatAsEsm: [".ts"]` + the `--experimental-vm-modules` node flag are what make the ESM workspace packages import correctly; `setup-env.ts` seeds the test environment.

### E2E Test Pattern

Boot the app with `createApplication()`, never by building a module and repeating the setup. A
hand-made copy drifted once: it had no auth middleware, and every route answered 404 or 401.

```typescript
import request from "supertest"
import { createApplication } from "../src/bootstrap"

let app: INestApplication<App>
beforeAll(async () => {
  app = (await createApplication()) as INestApplication<App>
  await app.init()
})
afterAll(() => app.close())

it("/api/v1/example/todos (GET) needs a session", async () => {
  await request(app.getHttpServer()).get("/api/v1/example/todos").expect(401)
})
```

- They need a **local** database with the schema and both seeds: `pnpm db:push`, `pnpm db:seed` and
  `pnpm db:seed:e2e`. Set `E2E_TEST_PASSWORD`, and `SEED_ADMIN_PASSWORD` or `E2E_ADMIN_PASSWORD`;
  the suite stops at the start without them.
- Sign in once per file and keep the cookie: Better Auth allows few attempts per window.
- `app.e2e-spec.ts` shows how to make and remove a fresh account.
- `contract-access.e2e-spec.ts` checks access and invalid input for **every** contract route by
  itself, new ones included. It reads the expected access **from the marker**, so it proves that a
  marker exists and is enforced. It can't tell that you chose the wrong one, or that ownership is
  missing. Write a test for the access you intended.

## Test Commands

```bash
# Unit tests
pnpm --filter @repo/backend test

# Unit tests in watch mode
pnpm --filter @repo/backend test:watch

# E2E tests
pnpm --filter @repo/backend test:e2e

# Coverage report
pnpm --filter @repo/backend test:cov

# Debug tests (attach Node inspector)
pnpm --filter @repo/backend test:debug

# Run specific test file
pnpm -F @repo/backend exec jest --runTestsByPath src/modules/v1/examples/todos/todos.service.spec.ts
```

## Test Organization Rules

1. **Unit tests** (`*.spec.ts`) — next to the file being tested
2. **E2E tests** (`*.e2e-spec.ts`) — in `apps/backend/test/`
3. **Test data factories** — defined in the same spec file or a shared `test/utils/` directory
4. **Mock helpers** — defined at the top of the spec file (per-file scope)
5. **No test barrel files** — import directly from test utilities

## Coverage Floors (enforced, per package)

These are the scaffold's minimums — a floor to raise as you add tested features, never lower (see `docs/QA-SETUP-CHANGES.md`). Example modules count too.

| Package | Lines | Functions | Branches | Statements |
|---|---|---|---|---|
| `apps/backend` | 25 | 20 | 20 | 25 |
| `apps/web` | 60 | 60 | 50 | 60 |
| `packages/contracts` | 90 | 90 | 85 | 90 |
| `packages/auth` | 80 | 80 | 30 | 80 |

| Package | Notes |
|---|---|
| `packages/db` | has `src/seed-guard.spec.ts` + a standalone `vitest.config.ts` (coverage covers `src/seed-guard.ts`, `src/utils/**`); real `test`/`test:cov` scripts |
| `packages/observability` | has `src/redaction.spec.ts` + a standalone `vitest.config.ts`; real `test`/`test:cov` scripts |

## Writing Good Tests

- **Name tests descriptively**: `"should return 404 when todo not found"` not `"test error"`
- **One assertion per behavior**: Test one logical outcome per `it()` block
- **Use factory functions**: Never hardcode test data inline
- **Mock at boundaries**: external APIs, and the database only when testing logic, not data rules
- **Test error paths**: Include tests for validation errors, not-found, unauthorized
- **Clean up**: Always close app in `afterAll`/`afterEach`
