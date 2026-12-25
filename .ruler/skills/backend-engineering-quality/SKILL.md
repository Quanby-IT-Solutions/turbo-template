---
name: backend-engineering-quality
description: Repository workflow for backend work. Start here when planning, building, changing, debugging or reviewing anything in apps/backend, packages/contracts, packages/db or packages/auth - endpoints, services, queries, schema, migrations, permissions, concurrency, idempotency, jobs, caching, slow or leaking APIs. Sizes the risk, routes to the right backend skill, and defines what counts as done. Load it for plans and diagnoses too, even short ones. Not for simple lookups, trivial fixes that leave access, queries, schema and contracts alone, web or Flutter UI, or infrastructure.
---

# Backend engineering quality

Start here for backend work. This skill sizes the task, names the other skills to load, and says what counts as done. It does not repeat them.

When instructions conflict, follow this order: security, privacy and data integrity; approved requirements; enforced repository rules; `.ruler/` guidance; repository skills; vendored skills; general habits.

**Asked only for a plan or review?** Do steps 1 to 3, name the checks step 5 would need, and answer in the conversation. Edit nothing, run no migration, and don't claim anything was measured.

## 1. Size the risk

Read the code first. Then pick the highest line that fits:

| Risk | Signs | Expect |
| --- | --- | --- |
| **Low** | One module, no schema change, no new access rule, at most an optional contract field, repeating it is harmless | The normal checks. No brief |
| **Medium** | New table or query, new endpoint with ownership, a new cache entry | A few lines on data, access and failure |
| **High** | Money or stock, permissions, tenants, sessions, anything concurrent or retried, a migration of a table with data, a **breaking** contract change | [references/backend-brief.md](references/backend-brief.md) before code, and an independent review after |

Keep low-risk work simple. A health check needs no threat model, and one query needs no repository layer.

## 2. Load only what the task needs

| Task | Load |
| --- | --- |
| An endpoint | `orpc-contracts`, `nestjs-framework` |
| Reading or writing data | the two above, `drizzle-postgres`, and `database-engineering` when rows are shared, joined or many |
| Query, index, schema or migration | `database-engineering`, `drizzle-postgres`, then the files it names for your topic in `supabase-postgres-best-practices` |
| Sign-in, sessions, roles, ownership, tenants | `better-auth` or `security-hardening`, and `backend-security-review` |
| Concurrent writes, retries, idempotency, money, jobs, external calls | `backend-reliability` and `database-engineering` |
| Slow, or using too much memory or CPU | `backend-performance`, `observability-sentry` for traces, and `systematic-debugging` when the cause is unknown |
| Redis, a cache, a rate limit | `redis-caching` |
| An error, a crash, an incident | `systematic-debugging`, `error-handling-logging`, and `observability-sentry` for traces and alerts |
| Rules that hold for every input | `property-based-testing`, then `backend-verification` |
| Writing or running tests | `testing-strategies` |
| Proving a medium or high-risk change | `backend-verification` |

A task can match several rows. Load the first skill now, and each other one when you reach that part, before you write about it. This holds for a plan too. For a pure web or Flutter task, load none of these.

## 3. Hold on to this architecture

It is a modular monolith. These are decisions, not defaults to revisit:

- Contracts first, in `packages/contracts`. Controllers implement them with `@Implement`; no raw REST routes, DTO classes or GraphQL.
- Services query Drizzle directly. No repository layer, TypeORM, Prisma or `@nestjs/drizzle`.
- Better Auth sessions, one access marker per route, ownership in the `where` clause.
- New modules start with `pnpm gen:module <name>`.
- Flutter does not share the TypeScript contracts. A changed response needs its Dart model changed by hand.

A new service, queue, message broker or abstraction needs a demonstrated need and a person's approval. So does a new dependency, a migration run against shared data, and anything in production.

## 4. Build

- Substantial work goes to the `backend-developer` agent, or `fullstack-developer` when web or mobile changes too. If you are that agent, do it yourself.
- Order: contract, schema, service, controller, tests.
- Let the database enforce what must always be true. Application checks are for good error messages.
- Decide what happens when it runs twice, runs at the same time, or stops halfway.

## 5. Done means

- `pnpm lint`, `typecheck` and `test` pass for the packages you touched, and `pnpm check:push` before handoff.
- Every route has its access marker, and `contract-access.e2e-spec.ts` passes. That proves the marker is enforced, not that it is the right one: test the access you intended, and ownership.
- Medium and high risk: the evidence `backend-verification` asks for.
- Clients still work, or the breaking change is named with its plan.

## 6. Report

The risk level and why, skills loaded, files changed, commands with their results, and what was not checked. Say "tested with 10 competing transactions", not "race-safe".

References: [NestJS](https://docs.nestjs.com/), [oRPC](https://orpc.dev/docs/contract-first/define-contract), [Drizzle](https://orm.drizzle.team/docs/overview).
