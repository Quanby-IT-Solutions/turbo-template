# Quanby Turbo Template

Workspaces: Next.js web (`apps/web`, port 3001), NestJS API (`apps/backend`, port 3000, `/api/v1`), Flutter (`apps/mobile`), shared packages (`packages/`), and tool presets (`tooling/`).

## Repository rules

- **Enforced** — Workspace imports and web server-only modules: `boundaries/workspace-imports` and `boundaries/server-only` in `tooling/eslint/boundaries.mjs`.
- **Enforced** — Explicit `any`, unsafe flows, floating promises, and type imports: `tooling/eslint/type-safety.mjs` and `type-safety.test.mjs`.
- **Enforced** — Kebab-case TS/TSX paths: `conventions/kebab-case-path` and `tooling/eslint/conventions.test.mjs`.
- **Enforced** — Lint suppression descriptions and allowlist: `tooling/eslint/disable-comments.mjs` and `disable-comments.test.mjs`.
- **Enforced** — Track deferred work in issues: `no-warning-comments` in `tooling/eslint/disable-comments.mjs`.
- **Enforced** — Markdown locations are checked by `apps/web/features/tickets/repo-hygiene.test.ts`. Don't create Markdown files unless the task asks for one. Put explanations in the PR description instead.
- **Enforced** — GitHub secret scanning push protection blocks supported credentials. Keep all real credentials out of commits.
- **Not enforceable** — Edit sources under `.ruler/` and run `pnpm ruler:apply`. Generated files are ignored and source ownership needs context.
- **Not enforceable** — Use pnpm and target scripts with `pnpm -F @repo/<name> <script>`. Translating upstream examples needs context. See [vendored skill overrides](.ruler/OVERRIDES.md).
- **Not enforceable** — Use `workspace:*` for internal dependencies and run `pnpm lint:ws` after dependency edits. Choosing a dependency and running a local check before handoff are workflow decisions.
- **Not enforceable** — Start new modules with `pnpm gen:module <name>` and make endpoint changes in `packages/contracts/` first. Checks validate the resulting code, not how it was created or edited.
- **Not enforceable** — Edit the Drizzle schema under `packages/db/src/` and review `pnpm db:generate` output before applying changes. Migration intent and data impact need review.
- **Not enforceable** — Use TypeScript for new JS-family implementation and infer types from schemas. Language exceptions and semantic duplication need judgment.
- **Not enforceable** — Update the matching validator and `.env.example` when introducing env keys. Default values and which keys require examples need review.
- **Not enforceable** — Resolve the lint issue before requesting a new suppression. The justification needs review.
- **Not enforceable** — Turn repeated review corrections into checks where practical. See `tooling/eslint/README.md` for the decision and review process.

### Before you finish

- **Not enforceable** — When applying `verification-before-completion` to a UI change, run `pnpm app:prove <feature-id>` and cite its summary and screenshots in the PR. Choosing the relevant journey and reviewing the evidence require judgment.
- **Enforced** — For a web feature, add or update the feature-map entry in `packages/e2e-web/feature-map.ts`. Run `pnpm -F @repo/e2e-web test:feature-map`.
- **Enforced** — `.husky/pre-push` runs affected lint and typecheck, then unit tests. Reproduce it with `pnpm check:push`.
- **Not enforceable** — Run `pnpm check:push` and `pnpm format:fix` before handoff. A local handoff can occur without pushing.

## Agents and skills

- **Not enforceable** — Load the matching repo skill and delegate substantial work to the matching agent. Selection depends on task scope. See `agent-skill-utilization.md`.
- **Not enforceable** — For work in `apps/backend`, `packages/contracts`, `packages/db` or `packages/auth`, load `backend-engineering-quality` first, and then the skills it names. This includes a plan, a diagnosis, or a question about how to design or change something, because the answer has to know this repository's limits. A simple lookup needs none. A one-line fix that doesn't touch access, a query filter, a lock, a transaction, the schema or a contract needs only the NestJS or oRPC skill. Delegate substantial work to `backend-developer`. High-risk work (money, permissions, tenants, concurrency, migrations of tables with data) also needs the evidence `backend-verification` names. Whether work is substantial or high-risk needs judgment.
- **Not enforceable** — For web UI, load `frontend-design-quality` before designing or changing it, and `frontend-browser-review` before calling a visible change finished. Whether a change is visible needs judgment.
- **Not enforceable** — For web motion beyond a simple transition, load `creative-motion` before planning or writing it and `motion-browser-review` before calling it finished, and delegate substantial motion work to `web-frontend-developer`. Whether motion is simple needs judgment.
- **Not enforceable** — For Flutter UI in `apps/mobile`, load `mobile-design-quality` before planning or changing it and `flutter-device-review` before calling a visible change finished, and delegate substantial work to `flutter-expert`. Web design and motion skills don't apply there. Whether work is substantial needs judgment.
- **Enforced** — Vendored frontend, motion, Flutter and backend skills match their pinned upstream files: `scripts/vendored-skills.test.mjs`.
- **Not enforceable** — Match workflow skills to the task: `grilling`, `spec-driven-development`, `planning-and-task-breakdown`, `test-driven-development`, `systematic-debugging`, `code-review-and-quality`, and `verification-before-completion`. Use the nearest installed equivalent for missing sibling skills and ask before creating a plan or spec at a default path. These choices depend on scope and user intent.
