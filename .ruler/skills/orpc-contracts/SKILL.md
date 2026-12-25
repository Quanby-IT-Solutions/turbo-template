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
updated: 2026-08-15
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
  ├── api-versions.config.ts   ← 7. Backend alias (v1Contract as v1)
  └── contract-types.ts        ← 8. Type inference (V1Inputs/V1Outputs)

apps/backend/src/modules/v1/[feature]/
  ├── [feature].controller.ts  ← 9. @Implement decorator + implement().handler()
  └── [feature].service.ts     ← 10. Typed service with V1Inputs

apps/web/
  └── features/[feature]/api/  ← 11. raw apiFetch + useQuery/useMutation hooks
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

// apps/backend/src/config/contract-types.ts
import type { InferContractRouterInputs, InferContractRouterOutputs } from "@orpc/contract"
import { type v1Contract } from "@repo/contracts"

export type V1Inputs = InferContractRouterInputs<typeof v1Contract>
export type V1Outputs = InferContractRouterOutputs<typeof v1Contract>
```

## Layer 9: Backend Controller

```typescript
// apps/backend/src/modules/v1/examples/todos/todos.controller.ts
import { Controller, UseInterceptors } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement } from "@orpc/server"
import { AllowAnonymous, Session, type UserSession } from "@thallesp/nestjs-better-auth"

import { v1 } from "@/config/api-versions.config"
import { RequirePermissions } from "@/shared/decorators/require-permissions.decorator"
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
import { eq } from "drizzle-orm"
import { todos } from "@repo/db/schema"
import { db } from "@/common/database/database.client"
import { type V1Inputs } from "@/config/contract-types"

type CreateTodoInput = V1Inputs["example"]["todo"]["create"]

@Injectable()
export class TodosService {
  async findAll() {
    return db.select().from(todos)
  }

  async findOne({ id }: { id: number }) {
    const [todo] = await db.select().from(todos).where(eq(todos.id, id))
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

## Layer 11: Frontend Hooks (raw `apiFetch`, NOT an oRPC client)

There is **no oRPC client wired into the web app**. `services/orpc/orpc-server.ts` is
an empty `export {}` placeholder; `createORPCClient` / `OpenAPILink` /
`createTanstackQueryUtils` are not used anywhere in `apps/web`. The oRPC packages are
installed only for the JSON serializer in `services/tanstack-query/query-client.ts`.
The frontend reaches the contract routes over plain REST with a hand-rolled
`apiFetch()` + query-key factories. See the `tanstack-query-orpc` skill for the full
offline/persistence pattern.

```typescript
// apps/web/features/todos/api/todos.hooks.ts
"use client"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { ApiError } from "@/core/lib/api-error"
import { env } from "@/env"

// apiFetch is defined inline in this feature hooks file — there is no
// `@/services/api/api-fetch` module.
const API_BASE = `${env.NEXT_PUBLIC_API_BASE_URL}/${env.NEXT_PUBLIC_API_VERSION}`

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...init?.headers },
  })
  if (!response.ok) {
    // backend returns { code, status, message } (Layer 10) → read body.message
    let message = `Request failed (${response.status})`
    try {
      const body = (await response.json()) as { message?: string }
      message = body?.message ?? message
    } catch {
      /* ignore non-JSON error bodies */
    }
    throw new ApiError(response.status, message)
  }
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export const todosKeys = {
  all: ["todos"] as const,
}

export function useTodosQuery() {
  return useQuery({
    queryKey: todosKeys.all,
    queryFn: () => apiFetch("/example/todos"),
    staleTime: 60 * 1000,
  })
}

export function useCreateTodoMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationKey: ["todos", "create"],
    mutationFn: (input) => apiFetch("/example/todos", { method: "POST", body: JSON.stringify(input) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: todosKeys.all }),
  })
}
```

Error handling: `apiFetch` throws `ApiError(status, message)` from `@/core/lib/api-error`;
classify on `ApiError.status` (401/403 = auth, 429 = rate limit), never on message text.
Invalidate with the `todosKeys` factory, not any `orpc.*.key()`.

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
