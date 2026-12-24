---
description: Next.js frontend conventions for apps/web
globs: ["apps/web/**/*.ts", "apps/web/**/*.tsx"]
alwaysApply: false
---

# Next.js web rules

- **Enforced** — Routing files stay thin: `app-structure/thin-routes` in `tooling/eslint/app-structure.mjs`.
- **Enforced** — Feature folder layout: `apps/web/test/architecture.test.ts` and its known-gaps allowlist.
- **Enforced** — Typed API client for product code: `contract-first/no-raw-fetch` in `tooling/eslint/contract-first.mjs` and the contract types in `apps/web/core/lib/api-client.ts`.
- **Enforced** — Effects in product code: `effects/no-effect-outside-core` in `tooling/eslint/effects.mjs`.
- **Enforced** — Raw and zero-delay timers: `timers/no-raw-timer` and `timers/no-zero-delay` in `tooling/eslint/timers.mjs`.
- **Not enforceable** — Put feature logic, server actions, and feature UI under `features/<name>/`. Put reusable UI in `core/components/` and integration code in `services/`. Decide reuse and ownership from the callers.
- **Not enforceable** — Use shadcn primitives for UI and name standalone hooks `use-<name>.ts`. Choose primitives and hook boundaries based on behavior.
- **Not enforceable** — Use CSS for simple transitions. Timelines and scroll scenes follow `creative-motion` and `docs/motion-standards.md`: GSAP needs approval before it is added, and only `core/motion/` imports it. Whether a scene needs GSAP depends on the design.
- **Not enforceable** — Classify API errors by status and invalidate the affected query keys. For offline writes, follow the `tanstack-query-orpc` skill for identity, idempotency, and replay. These choices depend on the request and data sensitivity.
- **Not enforceable** — Derive Better Auth URLs through `getAuthUrl()` and expose only browser-safe `NEXT_PUBLIC_*` values. Classifying data and deciding whether a new env key is needed require review.
