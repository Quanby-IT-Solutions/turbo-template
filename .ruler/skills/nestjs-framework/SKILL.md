---
name: nestjs-framework
version: 2.1.0
framework_versions:
  min: 11.0.0
  max: 11.x
  recommended: 11.x
description: This repo's NestJS 11 backend — contract-first oRPC controllers, Drizzle services, Better Auth sessions, and global Zod validation. Use when adding or changing a module, controller, service, guard, interceptor or filter in apps/backend. NOT a generic NestJS guide.
frameworks:
  - nestjs
  - orpc
  - drizzle-orm
  - better-auth
languages:
  - typescript
category: backend
updated: 2026-12-25
---

# NestJS Framework Skill (this repo)

## What this backend actually is

`apps/backend` is NestJS 11, but it does NOT use the conventional NestJS data/DTO
stack. Before writing anything, know what is TRUE here:

| Concern | This repo uses | NOT |
|---------|----------------|-----|
| Routing | oRPC `@Implement(contract)` + `implement().handler()` (one exception below) | `@Get`/`@Post`/`@Body` REST |
| Input/output validation | Zod contracts, checked by oRPC | class-validator DTOs, `@ApiProperty` |
| DB access | Drizzle `db` singleton, queried directly in services | TypeORM/`@InjectRepository`, repositories, entities |
| Auth | Better Auth cookie sessions, `@Session()` / `@AllowAnonymous()` | Passport, `AuthGuard('jwt')`, JWT strategy |
| Authorization | One access marker per route + global `RbacGuard` (enforced: `tooling/eslint/access-marker.mjs`) | `RolesGuard`/`@Roles` |
| Rate limit | `@nestjs/throttler` v6 + `@StrictThrottle()` | — |
| Errors | `ORPCError` in handlers; `HttpException*Filter`s | `NotFoundException` inside handlers |
| Serialization | `ZodSerializerInterceptor` | `ClassSerializerInterceptor` |
| Codegen | `pnpm gen:module <name>` (`turbo/generators/`) | `nest g` |

There is no `nest g`, no entities, no repositories, no DTO classes. For what to load for a task, start with `backend-engineering-quality`. Sibling
skills: `orpc-contracts`, `drizzle-postgres`, `better-auth`, `security-hardening`,
`error-handling-logging`, `redis-caching`.

**Routing exception — diagnostics (dev-only):** `modules/v1/diagnostics/diagnostics.controller.ts`
is the one plain-REST controller (`@Controller({ path: "diagnostics", version: "1" })`
with `@Get("sentry")` / `@Post("sentry/test-error")`). It has no contract in
`@repo/contracts` on purpose, and `V1Module` imports `DiagnosticsModule` only when
`NODE_ENV === "development"`, so outside development these routes are not registered
at all. Every other controller uses oRPC `@Implement`.

## Module Structure

```
apps/backend/src/
├── app.module.ts            # root: global pipe/interceptor/filters/guards, throttler, auth, redis
├── main.ts / bootstrap.ts / instrument.ts
├── common/
│   ├── database/database.client.ts   # Drizzle `db` singleton, `lockDb` for lock holders
│   ├── filters/                      # http-exception + sentry-exception
│   ├── redis/                        # provider, module, resilient-throttler storage
│   ├── rbac/ audit/ maintenance/ orpc/
├── config/                  # env.config, app.config, api-versions.config, pino-logger.config, ...
├── shared/
│   ├── decorators/          # authenticated, require-permissions, strict-throttle, feature-flag
│   ├── guards/              # throttler-proxy, rbac, session-auth, feature-flag
│   └── interceptors/        # idempotency.interceptor
└── modules/v1/
    ├── health/ me/ rbac/ tickets/ examples/todos/  # feature modules
    ├── diagnostics/         # plain-REST Sentry diagnostics, imported dev-only
    └── v1.module.ts         # imports the feature modules
```

### Feature Module (real: todos)

```typescript
// modules/v1/examples/todos/todos.module.ts
@Module({
  controllers: [TodosController],
  providers: [TodosService, IdempotencyInterceptor],
})
export class TodosModule {}
```

No barrels, co-located files, imports use the `@/` alias.

## Controller — contract-first oRPC

```typescript
// modules/v1/examples/todos/todos.controller.ts
import { Controller, UseInterceptors } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"

import { v1 } from "@/config/api-versions.config"
import { Authenticated } from "@/shared/decorators/authenticated.decorator"
import { StrictThrottle } from "@/shared/decorators/strict-throttle.decorator"
import { IdempotencyInterceptor } from "@/shared/interceptors/idempotency.interceptor"
import { TodosService } from "./todos.service"

@Controller() // no path — oRPC derives routes from the contract
export class TodosController {
  constructor(private readonly todosService: TodosService) {}

  @Authenticated() // every route carries exactly one access marker (enforced by lint)
  @Implement(v1.example.todo.list)
  async listTodos(@Session() session: UserSession) {
    return implement(v1.example.todo.list).handler(async () =>
      this.todosService.findAll({ authorId: session.user.id })
    )
  }

  @StrictThrottle()
  @Authenticated() // personal data: ownership decides, not a permission
  @UseInterceptors(IdempotencyInterceptor)
  @Implement(v1.example.todo.create)
  async createTodo(@Session() session: UserSession) {
    return implement(v1.example.todo.create).handler(async ({ input }) =>
      this.todosService.create({ payload: input, authorId: session.user.id })
    )
  }
}
```

**Rules:**
- `@Implement(contract)` on the method, `implement(contract).handler(...)` returned inside.
- The controller does NOT validate — oRPC checks input and output against the
  contract. The global Zod pipe and serializer cover Nest routes outside oRPC.
- `authorId` always comes from `session.user.id`, never from client input.

## Service — Drizzle, direct `db`

```typescript
// modules/v1/examples/todos/todos.service.ts
import { Injectable } from "@nestjs/common"
import { ORPCError } from "@orpc/server" // NOT NestJS HTTP exceptions
import { and, desc, eq } from "drizzle-orm"

import { type V1Inputs } from "@repo/contracts"
import { todos } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

type CreateTodoInput = V1Inputs["example"]["todo"]["create"]

@Injectable()
export class TodosService {
  async findAll({ authorId }: { authorId: string }) {
    return db
      .select()
      .from(todos)
      .where(eq(todos.authorId, authorId))
      .orderBy(desc(todos.completed), desc(todos.updatedAt))
  }

  async findOne({ id, authorId }: { id: number; authorId: string }) {
    const [todo] = await db
      .select()
      .from(todos)
      .where(and(eq(todos.id, id), eq(todos.authorId, authorId)))
    if (!todo) throw new ORPCError("NOT_FOUND", { message: `Todo ${id} not found` })
    return todo
  }

  async create({ payload, authorId }: { payload: CreateTodoInput; authorId: string }) {
    const [todo] = await db
      .insert(todos)
      .values({ title: payload.title, completed: payload.completed ?? false, authorId })
      .returning()
    if (!todo) throw new ORPCError("INTERNAL_SERVER_ERROR", { message: "Todo not created" })
    return todo
  }

  // Ownership is scoped IN the where clause: filter, don't fetch-then-check
  // (a check-then-write race between concurrent requests). 0 rows → 404, whether missing or not yours.
  async update({ payload, authorId }: { payload: V1Inputs["example"]["todo"]["update"]; authorId: string }) {
    const id = payload.id as number
    const [todo] = await db
      .update(todos)
      .set({ title: payload.title, completed: payload.completed ?? false, updatedAt: new Date() })
      .where(and(eq(todos.id, id), eq(todos.authorId, authorId)))
      .returning()
    if (!todo) throw new ORPCError("NOT_FOUND", { message: `Todo ${id} not found` })
    return todo
  }
}
```

**Rules:**
- Types come from `V1Inputs["path"]["to"]["procedure"]` / `V1Outputs[...]`.
- Import tables from `@repo/db/schema`; query `db` directly — no repository layer.
- Throw `ORPCError` (maps to HTTP status). NestJS HTTP exceptions inside a handler
  become a generic 500. Guards may throw NestJS exceptions (they run outside).

## Root Wiring (`app.module.ts`)

Global providers. Guards run in this order:

```typescript
providers: [
  { provide: APP_PIPE, useClass: ZodValidationPipe },          // input of routes outside oRPC
  { provide: APP_INTERCEPTOR, useClass: ZodSerializerInterceptor }, // their output
  { provide: APP_FILTER, useClass: SentryExceptionFilter },    // catch-all, FIRST
  { provide: APP_FILTER, useClass: HttpExceptionFilter },      // @Catch(HttpException)
  { provide: APP_GUARD, useClass: ThrottlerProxyGuard },       // rate limit
  { provide: APP_GUARD, useClass: RbacGuard },                 // the access marker
  { provide: APP_GUARD, useClass: SessionAuthGuard },          // needs a session, unless anonymous
]
```

Imports include `SentryModule.forRoot()`, `ConfigModule.forRoot({ load: [() => env] })`,
`LoggerModule.forRoot()` (nestjs-pino), `ThrottlerModule.forRootAsync(...)` (Redis
store), `AuthModule.forRoot({ auth: getAuth(), disableControllers: true,
disableGlobalAuthGuard: true })` (`SessionAuthGuard` takes the library guard's place),
`RedisModule`, `ORPCCommonModule`, `RbacModule`, `AuditModule`, `MaintenanceModule`, `V1Module`.

## Testing

Jest via ts-jest (`pnpm -F @repo/backend test`). Specs mock `@repo/db/schema`,
`@orpc/nest`, `@orpc/server`, `@thallesp/nestjs-better-auth`, and the `db`
singleton, then build a `TestingModule` with the real controller + service. The
generator's `turbo/generators/templates/{controller,service}.spec.ts.hbs` show
both shapes. Example modules count toward coverage like product code.

## Commands (pnpm + turbo — NO `nest g`)

```bash
pnpm -F @repo/backend dev            # nest start --watch
pnpm -F @repo/backend build          # nest build
pnpm -F @repo/backend test           # jest
pnpm -F @repo/backend lint           # eslint (skips env validation)
pnpm -F @repo/backend typecheck      # tsc --noEmit
pnpm db:push                         # push Drizzle schema (dev)
pnpm db:generate                     # generate migration SQL
```

## Adding a Feature

Scaffold it; do not copy a nearby module:

```bash
pnpm gen:module <name>      # kebab-case, e.g. widget-notes
```

It writes the contract + schema (+ schema test), the Drizzle table, the Nest
module, controller (`@Authenticated()` on every handler, idempotent create) and
service (each with a spec), and the web feature (`api/` hooks on the typed
client, `components/` view + test), and registers them in `v1.contract.ts`,
`V1Module` and `schema.ts`. The slice passes `pnpm lint && pnpm typecheck &&
pnpm test` and the architecture test as generated. Then:

1. `pnpm db:generate` for the table's migration (review it in its own commit).
2. Rename `title` / add fields in `<name>.schema.ts` first; types flow from it.
3. Swap `@Authenticated()` for `@RequirePermissions(...)` once the permission
   is in the RBAC catalog.

The templates live in `turbo/generators/templates/`; `turbo/generators/module-plan.ts`
decides what goes where.

## See Also

- [REFERENCE.md](./REFERENCE.md) — deeper: guards, filters, throttler, RBAC, idempotency
- [VALIDATION.md](./VALIDATION.md) — Zod validation pipeline specifics
- `turbo/generators/` — `pnpm gen:module` and its templates (the scaffolding source of truth)
- [examples/](./examples/) — Better Auth session guard; contract-first CRUD points at the live `examples/todos` module
