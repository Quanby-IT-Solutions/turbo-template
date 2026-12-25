# Vendored skill overrides

**Not enforceable** — Translate upstream commands to this workspace's package manager. The translation depends on the working directory and whether the binary is already installed.

| Upstream example | Workspace command |
| --- | --- |
| `npm install` | `pnpm install` |
| `npm ci` | `pnpm install --frozen-lockfile` |
| `npm install <dependency>` | `pnpm add <dependency>` (use `-F @repo/<name>` for a workspace) |
| `npm test` or `npm run <script>` | `pnpm test` or `pnpm <script>` |
| `npm test -- --coverage` | `pnpm test:cov` |
| `npm run lint -- --fix` | `pnpm lint:fix` |
| `npm test <path>` | Run the workspace's test runner directly, for example `pnpm -F @repo/web exec vitest run <path>` or `pnpm -F @repo/backend exec jest --runTestsByPath <path>`. Use paths relative to the workspace. |
| `npm audit` | `pnpm audit` |
| `npm run <script> --workspace <name>` | `pnpm -F @repo/<name> <script>` |
| `npx <tool>` | `pnpm dlx <tool>` for a one-off binary or `pnpm exec <tool>` for an installed binary |

**Not enforceable** — Follow the repo's `.ruler/*.md` guidance whenever a vendored skill conflicts with it. Keep the vendored files identified by `SOURCE.md` unchanged. Resolving conflicts and maintaining upstream provenance need review.

## Frontend design skills

**Not enforceable** — These rules replace the vendored defaults. `frontend-design-quality` decides which skill to load.

- **`impeccable`**
  - Run the launcher from the repository root and name the app: `.claude/skills/impeccable/scripts/impeccable context --target apps/web/app/<route>/page.tsx`. From another folder it misses `.impeccable/config.json`, which turns off telemetry, update checks and hooks.
  - The first run downloads its engine. If that is not allowed, use the skill's own fallback: read the context files directly, and say that the engine checks did not run.
  - Project context lives in `docs/PRODUCT.md` and `docs/DESIGN.md`. Create them only in a project built from this template, from confirmed facts. Don't write them to the root; the Markdown check rejects it.
  - Set `IMPECCABLE_OFFLINE=1` to keep new-work's concept roll off the network.
  - Don't run `install`, `update`, `link`, `hooks on`, `live`, `generate` or `overdrive`, or sign in, unless the user asks for that command.
- **`ui-ux-pro-max`**
  - Needs Python 3. Run `python3 .claude/skills/ui-ux-pro-max/scripts/search.py "<query>" --domain <domain>` from the root. If Python is missing, say so; don't install it.
  - Results are suggestions. Don't use `--persist` or `--force`, or adopt a generated palette, without approval. Its step "REQUIRED for new pages" does not apply here.
  - Skip its GSAP presets and any advice to add a package.
- **`playwright-cli`**: replace `playwright-cli` with `pnpm -s -F @repo/e2e-web exec playwright-cli`. Don't install it globally, attach to a personal browser, or save a signed-in state outside `.artifacts/`.
- **`vercel-composition-patterns`**: keep direct imports and existing component boundaries. React Compiler is on.
- **`frontend-design`**: use it for a new concept, never to restyle an existing brand.

## Motion skills

**Not enforceable** — `creative-motion` decides which of these to load. These rules replace the vendored defaults.

- **GSAP skills (`gsap-*`)**
  - They recommend GSAP for any animation. Here CSS comes first; `creative-motion` says when GSAP is worth it.
  - The skills are not the library. Don't run their `npm install`: `gsap` and `@gsap/react` need approval and the steps in `docs/motion-standards.md`.
  - Import GSAP only in `apps/web/core/motion/`. Their samples that use `useEffect` or import it in a component don't apply to `features/` or `app/`.
  - Ignore the sample that kills every ScrollTrigger. Stop only what the scene created.
  - ScrollSmoother, `scrollerProxy` and `normalizeScroll` stay off: scrolling is native. Remove `markers` and GSDevTools before finishing.
  - Links to `gsap-frameworks` do not apply. This is React only.
- **Emil Kowalski's skills**
  - `review-animations` is started by a person typing `/review-animations`. Don't start it, and don't read its files to imitate it. Use `motion-browser-review`.
  - `improve-animations` reports in the conversation. Don't create `plans/` or `animation-plans/`: the Markdown check rejects them. Don't use its `execute` variant, which opens the restricted skill's standards.
  - `find-animation-opportunities` only proposes. `remove-animations` edits code, so list what it would remove first, unless the user asked for the removal.
  - Some examples use Motion, Radix, Vaul or a Tailwind config. Translate them to CSS, Base UI and the tokens in `globals.css`. Don't install those packages.
  - `pick-ui-library`, `animate-expo` and other skills they mention are not installed. Where one says to stop and read `pick-ui-library`, use the existing shadcn primitives.
  - Duration limits apply to interface feedback, not to scroll-linked scenes.

## Mobile skills

**Not enforceable** — `mobile-design-quality` decides which skill to load for `apps/mobile`. These rules apply when a shared skill is used on Flutter.

- **`impeccable`**
  - Name a Dart file: `.claude/skills/impeccable/scripts/impeccable context --target apps/mobile/lib/<path>.dart`. It recognizes Flutter and loads its iOS and Android references.
  - Use its design principles, `ios.md`, `android.md`, `adapt.native.md` and `audit.native.md`. Their SwiftUI, Compose and SF Symbols advice describes intent; translate it to Flutter widgets.
  - Its detector, `shot`, `live` and browser tools read web pages. Don't run them on Flutter, and say that those checks did not run.
  - If it asks for `docs/PRODUCT.md`, the rule above holds: create it only from facts a person confirmed. Otherwise continue from the code.
- **`ui-ux-pro-max`**: add `--stack flutter` for Flutter guidance. Ignore rows that suggest Provider or BLoC; Riverpod is the choice here. Its `ux` results mix web and mobile, so translate or drop web advice.
- **`flutter-fix-layout-issues`**
  - It mentions MCP tools. They are not installed; read the exception from `flutter test` or `flutter run`.
  - Its `SizedBox` fix for unbounded height must not fix the height of text. Check the result at 2x text size.
- **Other Flutter guides** that import `package:material_ui`, or add `provider`, `http` or `flutter_driver`, don't fit this app. Translate them, and don't add the package.

## Backend skills

**Not enforceable** — `backend-engineering-quality` decides which skill to load. These rules replace the vendored defaults. What this repository already decided stays: pnpm, NestJS 11, oRPC with Zod, Drizzle used directly, Better Auth, ownership and access markers, immediate session revocation, the Redis failure modes in `redis-caching`, and Pino, OpenTelemetry and Sentry. Dependencies, migrations and anything in production need a person's approval.

- **`supabase-postgres-best-practices`**
  - Use it for PostgreSQL, not for the Supabase platform. Don't add its CLI, MCP server, Auth, Storage, Realtime, `pgmq` or `pg_cron`, or any extension.
  - Its description says to load it before any database change. Here `database-engineering` comes first and names the files to open.
  - It writes raw SQL. Change tables in `packages/db/src/schema.ts` and queries in Drizzle, and use its SQL to understand or check them.
  - Never run its `alter system`, `pg_reload_conf`, `grant` or session-wide `set` examples: server settings belong to whoever runs the database, and a session setting stays on a pooled connection. `SET LOCAL` inside a transaction is fine.
  - `create index concurrently` can't run in `pnpm db:migrate`, which is one transaction. See `database-engineering`.
  - Skip session-level advisory locks (`pg_advisory_lock`): with a pool, the unlock can reach another connection. Use `pg_advisory_xact_lock`.
  - Its row-level security pages use Supabase roles and `auth.uid()`. This database has no row-level security; access is checked in the query.
  - Its speed-ups and pool or memory formulas are illustrations. Measure here before repeating a number. PgBouncer advice applies only if a project adds one.
  - Its payment example calls the provider and then updates the row. `backend-reliability` says what happens when the process dies in between.
- **`property-based-testing`**
  - Samples are in Python. Here use `fast-check`, already in `packages/contracts` and `packages/e2e-web`. Adding it elsewhere needs approval.
  - `assume()` is `fc.pre()`, `@example` is the `examples` option, `max_examples` is `numRuns`. `packages/contracts/src/testing/` shows the local style.
  - Smart contracts, Echidna, Medusa and the evals its README describes don't apply. Those evals were not copied.
  - Its header has `effort: low`, which some agents apply while it is loaded. Reason about money or permission rules at your normal effort.
  - It is CC BY-SA 4.0. Don't paste its text into our skills, docs or code comments.
- **`code-review-and-quality`**: its performance checklist asks for one pool per process. Here there are three on purpose. Don't merge `lockDb` into `db`: requests holding a lock would again wait for connections that they hold themselves.
- **Other backend guides** that use TypeORM, Prisma, Passport, `@nestjs/drizzle`, DTO classes, REST decorators, GraphQL or NestJS 12 don't fit. Translate the idea, and don't add the package.
