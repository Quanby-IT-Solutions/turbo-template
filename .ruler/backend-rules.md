---
description: NestJS backend conventions for apps/backend
globs: ["apps/backend/**/*.ts"]
alwaysApply: false
---

# NestJS Backend Rules (`apps/backend/`)

## Directory Organization

```
apps/backend/src/
├── common/              # Reusable NestJS modules used across features
│   ├── database/        # Database module, providers, connection
│   ├── filters/         # Global exception filters
│   └── health/          # Health check endpoints
├── config/              # App configuration
│   ├── env.config.ts    # Environment validation
│   └── app.config.ts    # Feature flags, app settings
├── modules/             # Feature modules organized by API version
│   └── v1/
│       ├── app.module.ts
│       └── [feature]/
│           ├── [feature].module.ts
│           ├── [feature].controller.ts
│           ├── [feature].service.ts
│           ├── [feature].controller.spec.ts
│           └── [sub-feature]/
├── shared/              # Shared non-module code
│   ├── decorators/      # Custom decorators
│   ├── guards/          # Auth guards, role guards
│   ├── interceptors/    # Logging, transform interceptors
│   └── pipes/           # Validation pipes
├── utils/               # Pure utility functions (no NestJS dependencies)
├── main.module.ts       # Root module
└── main.ts              # Bootstrap entry point
```

## Folder Purposes

| Folder     | Purpose                                      | Example Contents                          |
| ---------- | -------------------------------------------- | ----------------------------------------- |
| `common/`  | NestJS modules imported by multiple features | `DBModule`, `HealthModule`, `CacheModule` |
| `config/`  | Environment and app configuration            | Env validation, feature toggles           |
| `modules/` | Business feature modules, versioned          | `v1/users/`, `v1/todos/`                  |
| `shared/`  | Reusable NestJS building blocks              | Decorators, guards, interceptors, pipes   |
| `utils/`   | Pure utility functions                       | String helpers, date formatting           |

### Key Distinctions

- **`common/`** = Full NestJS modules (things you `@Module({ imports: [...] })`)
- **`shared/`** = NestJS building blocks (decorators, guards, pipes - not full modules)
- **`utils/`** = Framework-agnostic helpers with no NestJS dependencies

## File Naming Conventions

- **Modules**: `[feature].module.ts`
- **Controllers**: `[feature].controller.ts`
- **Services**: `[feature].service.ts`
- **Tests**: `[feature].controller.spec.ts`, `[feature].service.spec.ts`
- **Guards**: `[name].guard.ts`
- **Decorators**: `[name].decorator.ts`
- **Interceptors**: `[name].interceptor.ts`
- **Pipes**: `[name].pipe.ts`
- **Filters**: `[name].filter.ts`

## Shared Package Integration

### Using `@repo/contracts`

DTOs and validation schemas are defined in the contracts package:

Routes in `src/modules/**` implement a contract with `@Implement`; a plain Nest route decorator there (`@Get`, `@Post`, `@Put`, `@Patch`, `@Delete`, `@Sse`, `@RequestMapping`, and the rest) is a lint error, and no file under `src/` may re-export one (`contract-first/no-raw-routes`, `tooling/eslint/contract-first.mjs`). Add the route to `@repo/contracts` first. The development-only diagnostics controller is the one listed exception.

```typescript
// In controller: input is validated against the contract's Zod schema
@Implement(v1.example.todo.create)
async createTodo() {
	return implement(v1.example.todo.create).handler(async ({ input }) => this.todosService.create(input))
}
```

### Using `@repo/db`

Access database schema from the db package:

```typescript
// In service
import { todos } from "@repo/db/schema"

import { DB, type DBType } from "@/common/database/database-providers"

@Injectable()
export class TodosService {
	constructor(@Inject(DB) private readonly db: DBType) {}

	async findAll() {
		return this.db.select().from(todos)
	}
}
```

## Environment Variables

Read env through the validated config, `import { env } from "@/config/env.config"`, so a missing or malformed variable fails at boot instead of deep in a request. Reading `process.env` anywhere else in `src/` (including `globalThis.process.env` and `env` imported from `node:process`) is a lint error, configured in `tooling/eslint/env-access.mjs`, plus a structural test that also covers the `*.config.*` files lint ignores. The listed exceptions are `env.config.ts` itself, `config/boot-env.ts` (the raw early-boot snapshot that Sentry (`instrument.ts`) and OpenTelemetry (`telemetry.ts`) read through `readBootEnv()`, because they run before config loads), and spec files. Every early-boot key is also in the main schema; `boot-env.spec.ts` compares the two lists. `SKIP_ENV_VALIDATION=true` stays the one escape hatch, never `CI=true`.

## API Versioning

- All feature modules live under `modules/v1/`, `modules/v2/`, etc.
- API prefix: `/api/v1/`, `/api/v2/`
- Version is set globally in `main.ts` with `app.enableVersioning()`

## Module Structure Pattern

Each feature module should follow this pattern:

```typescript
// todos.module.ts
@Module({
	controllers: [TodosController],
	providers: [TodosService],
	exports: [TodosService], // Only if needed by other modules
})
export class TodosModule {}
```

## Testing

- Unit tests: `*.spec.ts` next to the file being tested
- E2E tests: `test/` directory at app root
- Use `@nestjs/testing` for test utilities

## Common Patterns

### Dependency Injection

```typescript
@Injectable()
export class MyService {
	constructor(
		@Inject(DB) private readonly db: DBType,
		private readonly configService: ConfigService
	) {}
}
```

### Global Providers (in main.module.ts)

```typescript
providers: [
	{ provide: APP_PIPE, useClass: ZodValidationPipe },
	{ provide: APP_INTERCEPTOR, useClass: ZodSerializerInterceptor },
	{ provide: APP_FILTER, useClass: HttpExceptionFilter },
]
```
