---
description: No barrel files in apps (enforced by lint and a structural test)
globs: ["apps/**/*.ts", "apps/**/*.tsx"]
alwaysApply: true
---

# No Barrel Files

A file in `apps/` that only re-exports (`export … from`, `export *`, or import-then-export) adds a layer that hides where code lives, defeats tree-shaking and becomes the pattern the next agent copies. Import from the source file directly.

Package entrypoints (`packages/*/src/index.ts`, `@repo/db/schema`) are the exception: they define a package's public API.

**Enforced:** `app-structure/no-barrel` in `tooling/eslint/app-structure.mjs` (any file name, decided from the AST), plus a structural test in `tooling/eslint/app-structure.test.mjs` that an `eslint-disable` cannot silence.
