---
description: Next.js frontend conventions for apps/web
globs: ["apps/web/**/*.ts", "apps/web/**/*.tsx"]
alwaysApply: false
---

# Next.js Frontend Rules (`apps/web/`)

## Directory Organization

```
apps/web/
├── app/                  # ONLY Next.js reserved files (pages, layouts, routes)
│   ├── (site)/           # Route groups and page.tsx files only
│   ├── api/              # API routes only
│   └── layout.tsx        # Root layout
├── features/             # ALL business logic goes here
│   └── [feature-name]/
│       ├── api/          # TanStack Query hooks, fetch functions
│       ├── components/   # Feature-specific UI components
│       ├── lib/          # Feature-specific utilities
│       ├── server/       # Server actions, server-side logic
│       └── utils/        # Feature utilities
├── core/                 # Shared/reusable code
│   ├── components/       # Shared UI components
│   ├── context/          # React contexts
│   ├── hooks/            # Shared React hooks
│   ├── lib/              # Shared utilities
│   ├── styles/           # Global styles
│   └── middleware/       # Shared middleware
├── services/             # External service integrations
│   ├── better-auth/      # Auth client setup (baseURL from getAuthUrl())
│   ├── orpc/             # orpc-server.ts placeholder only (the typed client is core/lib/api-client.ts)
│   └── tanstack-query/   # QueryClient setup, persisted provider, cache identity
└── env.ts                # Environment validation
```

## Folder Purposes

| Folder      | Purpose                                          | Example Contents                        |
| ----------- | ------------------------------------------------ | --------------------------------------- |
| `app/`      | Next.js routing only (pages, layouts, routes)    | `page.tsx`, `layout.tsx`, `route.ts`    |
| `features/` | Business logic organized by feature              | `todos/`, `auth/`, `dashboard/`         |
| `core/`     | Shared code used across multiple features        | Components, hooks, utilities            |
| `services/` | External service integrations and configurations | Auth, API clients, third-party services |

### Key Distinction

- **`app/`** = Next.js routing only (no business logic)
- **`features/`** = All business logic and feature-specific code
- **`core/`** = Shared utilities and components
- **`services/`** = External integrations

## Business Logic Placement

- **ALL business logic** must go in `features/[feature-name]/` folders
- Keep features isolated and self-contained
- Never put business logic in the `app/` directory: a route that fetches becomes the pattern every later route copies. Routes render a `features/<name>/` module; importing `@tanstack/react-query`, the typed API client or `@repo/contracts` in `app/` is a lint error (`app-structure/thin-routes`, `tooling/eslint/app-structure.mjs`). `@/services/...` framework wiring (session gating, providers, analytics stamps) stays allowed.
- The `app/` directory should only contain Next.js routing files

## File Naming Conventions

- **Components**: kebab-case (`user-profile.tsx`, `document-signer.tsx`)
- **Files**: kebab-case (`user-profile.utils.ts`, `auth-validation.schema.ts`)
- **Folders**: kebab-case (`user-management/`, `document-signing/`)
- **Hooks**: `use-[name].ts` (`use-auth.ts`, `use-todos.ts`)
- **Query hooks**: `use-[resource]-query.ts`, `use-[resource]-mutation.ts`

## Data Fetching with TanStack Query

Product code reaches the backend through **one client typed by the `@repo/contracts` router**: `api` from `core/lib/api-client.ts` in the browser, `createServerApiClient()` from `core/lib/api-server.ts` (`server-only`; forwards the request's cookies and `x-forwarded-for`, uses `getServerApiUrl()`) in server components. A wrong path or payload is a type error; responses are typed by the contract but not validated at runtime (dates arrive as ISO strings). It sends `credentials: "include"` and throws `ApiError` with the status and `Retry-After`. Raw `fetch(` in `features/` and `app/` is a lint error (`contract-first/no-raw-fetch` in `tooling/eslint/contract-first.mjs`; the connectivity probe is the one exception). A route the client lacks goes into `@repo/contracts` first. `services/orpc/orpc-server.ts` remains an empty placeholder.

```typescript
import { api } from "@/core/lib/api-client"

export const todosKeys = { all: ["todos"] as const }

export function useTodosQuery() {
	return useQuery({ queryKey: todosKeys.all, queryFn: () => api.example.todo.list() })
}
// Per-call headers: api.example.todo.create(input, { context: { headers: { "Idempotency-Key": key } } })
```

- Classify errors by `ApiError.status` (401/403 = auth, 429 = rate limit), never by message text.
- Invalidate with `queryClient.invalidateQueries({ queryKey: todosKeys.all })`.

### Offline-capable mutations

Mutations that must survive an offline reload are registered as **mutation defaults** under a stable key (`registerTodosMutationDefaults(queryClient)` sets `mutationFn`/`onMutate`/`onError`/`onSettled`/`retry` for `["todos","create"|"update"|"delete"]`), and the hooks are thin `useMutation({ mutationKey })` wrappers that stamp identity + idempotency onto the vars. Only variables are persisted, so defaults are re-registered before `resumePausedMutations()`. Optimistic rows use `id: "optimistic-<uuid>"`; auth errors (401/403) are never retried.

### QueryClient + persistence

`services/tanstack-query/query-client.ts` builds the client with `networkMode: "offlineFirst"`, `gcTime` 24h, an oRPC-serializer `queryKeyHashFn`, and exported `serializeQueryData`/`deserializeQueryData` helpers. `services/tanstack-query/provider.tsx` wraps the app in **`PersistQueryClientProvider`** backed by IndexedDB (`idb-keyval`), identity-scoped per user, replaying paused mutations on reconnect. `NON_PERSISTED_QUERY_ROOTS = ["session","rbac"]` are excluded from disk via `shouldPersistQuery` so a shared browser profile never restores another user's identity or email directory. See the `tanstack-query-orpc` skill for the full pattern.

## Component Structure

- Use Shadcn UI components as the base component library
- Feature-specific components go in `features/[feature-name]/components/`
- Shared components go in `core/components/`
- Follow React best practices with hooks and functional components
- No `useEffect`/`useLayoutEffect`/`useInsertionEffect` in `features/` or `app/` (lint: `effects/no-effect-outside-core`, `tooling/eslint/effects.mjs`). Use TanStack Query for data, an event handler for actions, derived state for computed values, or a named hook in `core/hooks/` (`useSubscription`, `useOncePerKey`, `useBeforePaintEffect`, `useTimeout`) for a real subscription.
- No raw `setTimeout`/`setInterval`/`setImmediate`/`requestAnimationFrame`/`requestIdleCallback` (or Node `timers` imports) in `features/` or `app/`, and no zero-delay timer anywhere (lint: `timers/*`, `tooling/eslint/timers.mjs`). Use `delay()`, `withTimeout()`, `repeatEvery()` from `core/lib/timing/timing.ts` or `useTimeout()` from `core/hooks/use-timeout.ts`.

### Component Pattern

```tsx
// features/todos/components/todo-card.tsx
interface TodoCardProps {
	todo: Todo
	onComplete: (id: number) => void
}

export function TodoCard({ todo, onComplete }: TodoCardProps) {
	return (
		<Card>
			<CardHeader>
				<CardTitle>{todo.title}</CardTitle>
			</CardHeader>
			<CardContent>
				<Button onClick={() => onComplete(todo.id)}>Complete</Button>
			</CardContent>
		</Card>
	)
}
```

## Server Actions

For mutations that need server-side logic:

```typescript
// features/todos/server/actions.ts
"use server"

import { db } from "@repo/db"
import { todos } from "@repo/db/schema"

export async function createTodoAction(data: CreateTodo) {
	const [todo] = await db.insert(todos).values(data).returning()
	return todo
}
```

## Authentication

Using Better Auth client. The `baseURL` comes from `getAuthUrl()`, not an env var — there is **no `NEXT_PUBLIC_BETTER_AUTH_URL`**.

```typescript
// services/better-auth/lib/utils.ts
import { cache } from "react"
import { getApiUrl } from "@/core/lib/utils"

// Better Auth routes live under `/api/{version}/auth` on the backend.
export const getAuthUrl = cache(() => `${getApiUrl()}/auth`)
```

```typescript
// services/better-auth/auth-client.ts
import { createAuthClient } from "better-auth/react"

import { getAuthUrl } from "./lib/utils"

export const authClient = createAuthClient({
	baseURL: getAuthUrl(),
}) as ReturnType<typeof createAuthClient>

export const { signIn, signUp, signOut, useSession } = authClient
```

`getApiUrl()` (`core/lib/utils.ts`) composes `NEXT_PUBLIC_API_BASE_URL` + `NEXT_PUBLIC_API_VERSION`, so `getAuthUrl()` resolves to `${API_BASE}/${version}/auth`.

## Feature Module Pattern

Each feature should be self-contained:

```
features/todos/
├── api/
│   └── todos.hooks.ts    # All query and mutation hooks for this feature
├── components/
│   ├── todo-card.tsx
│   ├── todo-list.tsx
│   └── create-todo-form.tsx
├── lib/
│   └── todo-utils.ts
└── server/
    └── actions.ts
```

## Environment Variables

- Define in `env.ts` using a validation library (e.g., `@t3-oss/env-nextjs`)
- Always prefix client-side variables with `NEXT_PUBLIC_`
- Update `.env.example` when adding new variables
