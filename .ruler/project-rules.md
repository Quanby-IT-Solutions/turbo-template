---
description: General monorepo rules and conventions
globs: ["**/*.ts", "**/*.tsx", "**/*.js", "**/*.jsx", "**/*.dart"]
alwaysApply: true
---

# Workspace commands

- **Enforced** — `pnpm lint` fails on ESLint warnings. `pnpm format` checks Prettier formatting and `pnpm typecheck` runs the compiler. See root and workspace `package.json` scripts.

Common commands are listed in the root `package.json` and `README.md`. Use `pnpm dev` for all apps or `pnpm dev:web`, `pnpm dev:backend`, and `pnpm dev:mobile` individually. The root scripts also expose `pnpm db:migrate`, `pnpm db:seed`, `pnpm db:studio`, and `pnpm auth:generate`.
