# Vendored skill overrides

**Not enforceable** — Translate upstream commands to this workspace's package manager. The translation depends on the working directory and whether the binary is already installed.

| Upstream example | Workspace command |
| --- | --- |
| `npm install` | `pnpm install` |
| `npm ci` | `pnpm install --frozen-lockfile` |
| `npm install <dependency>` | `pnpm add <dependency>` (use `-F @repo/<name>` for a workspace) |
| `npm test` or `npm run <script>` | `pnpm test` or `pnpm <script>` |
| `npm run <script> --workspace <name>` | `pnpm -F @repo/<name> <script>` |
| `npx <tool>` | `pnpm dlx <tool>` for a one-off binary or `pnpm exec <tool>` for an installed binary |

**Not enforceable** — Preserve the vendored files identified by `SOURCE.md` and apply repo-specific guidance here. Upstream provenance needs review.
