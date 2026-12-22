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
