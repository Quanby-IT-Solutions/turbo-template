---
description: Shared packages and tooling conventions
globs: ["packages/**/*.ts", "tooling/**/*.ts", "tooling/**/*.js", "tooling/**/*.mjs"]
alwaysApply: false
---

# Shared packages and tooling

- **Enforced** — Allowed dependency directions and public workspace import paths: `boundaries/workspace-imports` in `tooling/eslint/boundaries.mjs`.
- **Not enforceable** — Put shared application code in `packages/` and tool presets in `tooling/`. Match workspace manifests and ESLint, TypeScript, and Prettier presets to an existing workspace of the same kind. The correct preset depends on the runtime.
- **Not enforceable** — Expose the public API through the package's `exports` and keep implementation private. An index entrypoint is common, but packages with multiple subpaths or no runtime API use different exports.
- **Not enforceable** — Co-locate package types with their consumers when practical. Contract and schema exports can be shared across workspaces. Placement depends on the public API.
- **Not enforceable** — Minimize dependencies and prefer a peer dependency when the consumer supplies the framework. Ownership and version compatibility need review.
