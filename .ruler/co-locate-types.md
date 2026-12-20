---
description: No type-only files in apps; co-locate types (enforced by lint and a structural test)
globs: ["apps/**/*.ts", "apps/**/*.tsx"]
alwaysApply: true
---

# Co-locate Types

A file in `apps/` that exports only types, interfaces or enums separates them from the code that gives them meaning, and drifts. Declare a type next to its only consumer. Types shared across apps go in `@repo/contracts` (for example `V1Inputs`/`V1Outputs`, inferred from the contract) and are inferred from schemas with `z.infer`, not restated.

`packages/` is unaffected: `@repo/contracts` and `@repo/db/schema` exist to share types.

**Enforced:** `app-structure/no-type-only-file` in `tooling/eslint/app-structure.mjs`, plus the structural test in `tooling/eslint/app-structure.test.mjs` that an `eslint-disable` cannot silence.
