---
name: orpc-contracts
description: oRPC contract-first API design for this monorepo. Use when creating API endpoints, defining schemas, implementing controllers, building frontend hooks, or working with @repo/contracts, @orpc/contract, @orpc/server, @orpc/nest, or @orpc/client. Triggers on tasks involving API routes, Zod schemas for contracts, type-safe RPC, or end-to-end type safety.
frameworks:
  - orpc
  - nestjs
  - nextjs
languages:
  - typescript
category: api
updated: 2026-12-25
---

# oRPC Contract-First API Design Skill

## Quick Reference

**When to Use**: Creating API endpoints, defining Zod schemas for contracts, implementing backend controllers, or building frontend query hooks

**Key Principle**: Contract-first — define schemas and routes in `@repo/contracts`, then implement on both backend and frontend with full type safety

**Packages**: `@orpc/contract` (schemas), `@orpc/server` + `@orpc/nest` (backend), `@orpc/client` + `@orpc/openapi-client` + `@orpc/tanstack-query` (frontend)

## Complete Flow: Schema → Contract → Implementation → Consumption

```
packages/contracts/src/modules/v1/[feature]/
  ├── [feature].schema.ts     ← 1. Zod schemas (no oRPC dependency)
  └── [feature].contract.ts   ← 2. oRPC route definitions

packages/contracts/src/modules/v1/
  ├── [group]/v1.[group].ts   ← 3. Feature router (groups related contracts)
  └── v1.contract.ts          ← 4. Version router (applies /v1 prefix)

packages/contracts/src/
  ├── contracts.ts             ← 5. Central registry (re-exports)
  └── index.ts                 ← 6. Package entrypoint

apps/backend/src/config/
  └── api-versions.config.ts   ← 7. Backend alias (v1Contract as v1)
                                  8. V1Inputs/V1Outputs come from @repo/contracts

apps/backend/src/modules/v1/[feature]/
  ├── [feature].controller.ts  ← 9. @Implement decorator + implement().handler()
  └── [feature].service.ts     ← 10. Typed service with V1Inputs

apps/web/
  └── features/[feature]/api/  ← 11. typed `api` client + useQuery/useMutation hooks
```

## Layer 1: Schema Definition (`.schema.ts`)

```typescript
// packages/contracts/src/modules/v1/examples/todos/todos.schema.ts
import { z } from "zod"

// Base schema — represents the full resource
export const TodoSchema = z.object({
  id: z.number().int().positive(),
  title: z.string().min(1, "Title is required").max(255, "Title too long"),
  completed: z.boolean().default(false),
  authorId: z.string(),
  createdAt: z.union([z.date(), z.string()]).transform(val =>
    typeof val === "string" ? new Date(val) : val
  ),
  updatedAt: z.union([z.date(), z.string()]).transform(val =>
    typeof val === "string" ? new Date(val) : val
  ),
})

// Input schemas — derived from base using .pick() and .partial()
export const CreateTodoSchema = TodoSchema.pick({ title: true, completed: true })
export const UpdateTodoSchema = TodoSchema.pick({ title: true, completed: true }).partial()
export const TodoIdSchema = z.object({ id: z.coerce.number().int().positive() })
export const UpdateTodoRequestSchema = TodoIdSchema.extend(UpdateTodoSchema.shape)

// Inferred TypeScript types
export type Todo = z.infer<typeof TodoSchema>
export type CreateTodoInput = z.infer<typeof CreateTodoSchema>
export type UpdateTodoRequest = z.infer<typeof UpdateTodoRequestSchema>
export type TodoIdInput = z.infer<typeof TodoIdSchema>
```

**Rules:**
- No `@orpc` imports — schemas are framework-agnostic
- Derive input schemas from base using `.pick()`, `.partial()`, `.extend()`
- Export TypeScript types via `z.infer<typeof>`
- Use `.js` extension in relative imports (ESM)

## Layer 2: Contract Definition (`.contract.ts`)

```typescript
// packages/contracts/src/modules/v1/examples/todos/todos.contract.ts
import { oc } from "@orpc/contract"
import { z } from "zod"

import { CreateTodoSchema, TodoIdSchema, TodoSchema, UpdateTodoRequestSchema } from "./todos.schema.js"

export const todoContract = {
  list: oc
    .route({ method: "GET", path: "/todos", summary: "List all todos", tags: ["Todos"] })
    .output(z.array(TodoSchema)),

  get: oc
    .route({ method: "GET", path: "/todos/{id}", summary: "Get todo by ID", tags: ["Todos"] })
    .input(TodoIdSchema)
    .output(TodoSchema),

  create: oc
    .route({ method: "POST", path: "/todos", summary: "Create todo", tags: ["Todos"] })
    .input(CreateTodoSchema)
    .output(TodoSchema),

  update: oc
    .route({ method: "PUT", path: "/todos/{id}", summary: "Update todo", tags: ["Todos"] })
    .input(UpdateTodoRequestSchema)
    .output(TodoSchema),

  delete: oc
    .route({ method: "DELETE", path: "/todos/{id}", summary: "Delete todo", tags: ["Todos"] })
    .input(TodoIdSchema)
    .output(z.object({ success: z.boolean(), id: z.number() })),
}
```

**Rules:**
- Each procedure = one HTTP method + path
- Routes do NOT include `/v1/` prefix (added by version router)
- `{id}` path params are parsed from the input schema
- Include `summary` and `tags` for OpenAPI/Scalar docs
- Public endpoints are marked at the CONTROLLER layer with `@AllowAnonymous()`
  (see Layer 9), NOT in the contract `spec`. The contract stays transport-agnostic.

## Layer 3: Feature Router

```typescript
// packages/contracts/src/modules/v1/examples/v1.example.ts
import { oc } from "@orpc/contract"
import { todoContract } from "./todos/todos.contract.js"

export const v1Example = oc.prefix("/example").router(
  oc.router({ todo: todoContract })
)
```

## Layer 4: Version Router

```typescript
// packages/contracts/src/modules/v1/v1.contract.ts
import { oc } from "@orpc/contract"
import { v1Example } from "./examples/v1.example.js"
import { healthContract } from "./health/health.contract.js"
import { meContract } from "./me/me.contract.js"
import { rbacContract } from "./rbac/rbac.contract.js"
import { ticketContract } from "./tickets/tickets.contract.js"

export const v1Contract = oc.prefix("/v1").router(
  oc.router({
    health: healthContract,
    example: v1Example,
    me: meContract,
    rbac: rbacContract,
    ticket: ticketContract,
  })
)
export type V1Contract = typeof v1Contract
```

## Layer 5-6: Package Export

```typescript
// packages/contracts/src/contracts.ts
export { v1Contract, type V1Contract } from "./modules/v1/v1.contract.js"

// packages/contracts/src/index.ts
export * from "./contracts.js"
```

## Layer 7-8: Backend Config

```typescript
// apps/backend/src/config/api-versions.config.ts
import { v1Contract } from "@repo/contracts"
export { v1Contract as v1 }

// packages/contracts/src/modules/v1/v1.contract.ts, exported by @repo/contracts
import type { InferContractRouterInputs, InferContractRouterOutputs } from "@orpc/contract"

export type V1Inputs = InferContractRouterInputs<typeof v1Contract>
export type V1Outputs = InferContractRouterOutputs<typeof v1Contract>
```

## Layer 9: Backend Controller

```typescript
// apps/backend/src/modules/v1/examples/todos/todos.controller.ts
import { Controller, UseInterceptors } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"

import { v1 } from "@/config/api-versions.config"
import { Authenticated } from "@/shared/decorators/authenticated.decorator"
import { StrictThrottle } from "@/shared/decorators/strict-throttle.decorator"
import { IdempotencyInterceptor } from "@/shared/interceptors/idempotency.interceptor"
import { TodosService } from "./todos.service"

@Controller()
export class TodosController {
  constructor(private readonly todosService: TodosService) {}

  @Authenticated() // any signed-in user; the service limits it to their own rows
  @Implement(v1.example.todo.list)
  async listTodos(@Session() session: UserSession) {
    return implement(v1.example.todo.list).handler(async () => {
      return this.todosService.findAll({ authorId: session.user.id })
    })
  }

  @StrictThrottle() // opt this mutation into the strict rate limiter
  @Authenticated() // for role-gated routes: @RequirePermissions("resource:action")
  @UseInterceptors(IdempotencyInterceptor) // replay cache keyed on (authorId, key)
  @Implement(v1.example.todo.create)
  async createTodo(@Session() session: UserSession) {
    return implement(v1.example.todo.create).handler(async ({ input }) => {
      return this.todosService.create({ payload: input, authorId: session.user.id })
    })
  }
}
```

**Pattern:**
- `@Implement(v1.path.to.procedure)` — registers route with oRPC
- `implement(v1.path.to.procedure).handler(async ({ input }) => {})` — typed handler
- Controller does NOT validate — oRPC validates against contract schemas automatically

**Controller-layer decorators (all real; see the v1 controllers):**
- Access marker, exactly one per route: `@RequirePermissions("resource:action")`, `@Authenticated()`, `@OptionalAuth()` or `@AllowAnonymous()` (enforced: lint rule `access-marker/require-access-marker` in `tooling/eslint/access-marker.mjs`; `RbacGuard` denies an unmarked route with 403; `apps/backend/test/access-markers.e2e-spec.ts` checks every registered route).
- `@Session()` / `type UserSession` — authenticated user; read `session.user.id`.
- `@RequirePermissions(...names)` (`shared/decorators/require-permissions.decorator.ts`)
  — enforced by the global `RbacGuard` with AND semantics.
- `@StrictThrottle()` (`shared/decorators/strict-throttle.decorator.ts`) — opts a
  mutation into the `strict` named limiter; reads stay on `default`.
- `@UseInterceptors(IdempotencyInterceptor)` — replay-cache mutations.

## Layer 10: Backend Service

```typescript
// apps/backend/src/modules/v1/examples/todos/todos.service.ts
import { Injectable } from "@nestjs/common"
import { ORPCError } from "@orpc/server" // NOT NestJS HTTP exceptions — see note below
import { and, eq } from "drizzle-orm"
import { type V1Inputs } from "@repo/contracts"
import { todos } from "@repo/db/schema"
import { db } from "@/common/database/database.client"

type CreateTodoInput = V1Inputs["example"]["todo"]["create"]

@Injectable()
export class TodosService {
  // Personal rows: the owner is part of every filter, never checked afterwards.
  async findAll({ authorId }: { authorId: string }) {
    return db.select().from(todos).where(eq(todos.authorId, authorId))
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
    const [todo] = await db.insert(todos).values({
      title: payload.title,
      completed: payload.completed ?? false,
      authorId,
    }).returning()
    return todo
  }
}
```

**Pattern:**
- Type service inputs from `V1Inputs["path"]["to"]["procedure"]`
- No manual validation — contract handles it
- Direct Drizzle queries with `@repo/db/schema`

### Error handling inside oRPC handlers (IMPORTANT)

**Do NOT throw NestJS HTTP exceptions (`NotFoundException`, `ForbiddenException`,
`ConflictException`, …) from code that runs inside `implement().handler()`.** oRPC
catches them and returns a generic `INTERNAL_SERVER_ERROR 500` — the real status
and message are lost. (This is why a "not found" or "forbidden" wrongly shows up
as a 500 in the browser.)

Throw `ORPCError` from `@orpc/server` instead. Its code maps to the HTTP status:

```typescript
import { ORPCError } from "@orpc/server"

if (!role) throw new ORPCError("NOT_FOUND", { message: `Role ${id} not found` })       // 404
if (existing) throw new ORPCError("CONFLICT", { message: "Name already taken" })        // 409
if (isProtected) throw new ORPCError("FORBIDDEN", { message: "Cannot delete Admin" })   // 403
if (bad) throw new ORPCError("BAD_REQUEST", { message: "Invalid permissions" })         // 400
```

Common codes → status: `BAD_REQUEST` 400, `UNAUTHORIZED` 401, `FORBIDDEN` 403,
`NOT_FOUND` 404, `CONFLICT` 409, `INTERNAL_SERVER_ERROR` 500. Response body is
`{ code, status, message }`; frontend `fetch` wrappers should read `body.message`.

> Guards (`@RequirePermissions`, auth) run OUTSIDE the handler, so exceptions they
> throw map to status codes normally — only handler/service code needs `ORPCError`.

## Layer 11: Web Hooks (the typed `api` client)

`apps/web/core/lib/api-client.ts` exports `api`, a client typed by the contract. It is the only
way product code calls the backend: a raw `fetch` in `features/` or `app/` is a lint error.
Server components use `createServerApiClient()` from `api-server.ts`.

```typescript
// apps/web/features/todos/api/todos.hooks.ts
import { api } from "@/core/lib/api-client"

export const todosKeys = { all: ["todos"] as const }

export function useTodosQuery() {
  return useQuery({ queryKey: todosKeys.all, queryFn: () => api.example.todo.list() })
}
```

- Inputs and outputs are typed, but **answers are not checked at runtime**: a date arrives as a
  string even where the schema says `Date`.
- Failures throw `ApiError` with `status` and `retryAfter`. Decide by status, never by message.
- Writes that must survive being offline have more rules: see `todos.hooks.ts` and
  `tanstack-query-orpc`.

## Changing a Contract Someone Uses

A web tab stays open for days, and a mobile app for months. Type checks only cover the clients in
this repository at this commit.

| Change | Breaks | Do |
|--------|--------|----|
| New optional input, new output field | No | Go ahead |
| New **required** input, stricter `.min()`, `.max()` or pattern | Yes, for old clients | Make it optional with a default first |
| Removed or renamed field | Yes | Add the new one, keep the old, remove later |
| Narrower type, nullable where it wasn't, new enum value in an **output** | Often | Clients that switch on it need a fallback first |
| Different status, error code or message shape | Yes: retries, sign-in and offline replay read the status | Treat as breaking |
| Different default, order, page size, or meaning of a field | Yes, without any type error | Say it in the pull request, and version it if clients depend on it |

- Prefer adding. When it must break, add a new version in `API_VERSIONS` and give the old one an end.
- Page with a cursor over a unique order, and keep the order part of the contract.
- **Flutter doesn't share these types.** Change its Freezed model and repository by hand, and test
  `fromJson` with a real answer.
- `packages/contracts` tests every request schema with generated input. Add a schema test for
  rules the types can't show.

## Adding a New Feature Checklist

1. Create `[feature].schema.ts` in `packages/contracts/src/modules/v1/[group]/[feature]/`
2. Create `[feature].contract.ts` referencing schemas
3. Add to feature router (e.g., `v1.example.ts`) or create new group
4. Add group to version router (`v1.contract.ts`) if new
5. Re-export from `contracts.ts` if new version router
6. Create `[feature].controller.ts` with `@Implement` decorators
7. Create `[feature].service.ts` with `V1Inputs` types
8. Create `[feature].module.ts` and register in `V1Module`
9. Create `[feature].hooks.ts` in `apps/web/features/[feature]/api/`
10. Build UI components using the hooks

`pnpm gen:module <name>` writes all of these. Start there.
