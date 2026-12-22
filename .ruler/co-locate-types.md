---
description: No type-only files in apps; co-locate types (enforced by lint and a structural test)
globs: ["apps/**/*.ts", "apps/**/*.tsx"]
alwaysApply: true
---

# Co-locate types

**Enforced** — No type-only files in apps: `app-structure/no-type-only-file` and `tooling/eslint/app-structure.test.mjs`.

**Not enforceable** — Declare each type near its consumer and share contract-derived types through `@repo/contracts`. Co-location beyond the file check depends on ownership.
