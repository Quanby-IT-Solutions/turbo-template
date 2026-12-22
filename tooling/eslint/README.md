# @repo/eslint-config

The ESLint presets every workspace uses, and the home of the repo's guardrails:
checks that turn a mistake we keep correcting into one the tools catch.

| File                              | What it holds                                                                                                                                                                              |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `next.mjs`, `nest.mjs`, `pkg.mjs` | Presets for the web app, the backend and packages                                                                                                                                          |
| `type-safety.mjs`                 | Type-safety rules as errors, the `any` guidance message, the test allowlist                                                                                                                |
| `access-marker.mjs`               | One access marker per backend route; the banned library decorators                                                                                                                         |
| `boundaries.mjs`                  | The dependency table; workspace imports and the web server/client split                                                                                                                    |
| `effects.mjs`                     | Effects only in core hooks: `useEffect`/`useLayoutEffect`/`useInsertionEffect` banned in web `features/` and `app/`                                                                        |
| `timers.mjs`                      | Raw timers banned in web `features/` and `app/` (use `core/lib/timing/`); zero-delay timers banned everywhere in apps/web                                                                  |
| `app-structure.mjs`               | No barrel or type-only files in apps (lint + structural test); `app/` routes stay thin                                                                                                     |
| `conventions.mjs`                 | Kebab-case TS/TSX files and folders in apps/ and packages/ (lint + structural test); `size-*` for equal `w-*`/`h-*` in apps/web (shadcn `core/components/ui` excluded)                     |
| `env-access.mjs`                  | Backend `process.env` only through `@/config/env.config` (lint + structural test; exceptions: the config, the early-boot snapshot, specs)                                                  |
| `disable-comments.mjs`            | `eslint-disable` needs a reason, no blanket or unused disables; tests/CLI allow `console`/env by config; remaining directives must match `disable-allowlist.json` (test reports the count) |
| `guardrail-loop.mjs`              | The weekly sample and the monthly count below                                                                                                                                              |

## From a review correction to a guardrail

A correction should be made once. When a review corrects a mistake that has
been corrected before:

1. Tick the reviewer box in the PR template and file a **Guardrail** issue
   (`.github/ISSUE_TEMPLATE/guardrail.yml`): the bad pattern, the correct
   alternative, example files and the proposed check type.
2. Build the guardrail with the checklist below.
3. Close the issue as completed when it ships. That is what the monthly count
   reads.

### Fix precedence

Use the first that works:

1. **API change.** Remove the bad choice, so the wrong code cannot be written.
2. **Check.** A lint rule, test or type error that catches it.
3. **Prose.** A rule in `.ruler/`, only for what needs judgment.

### Guardrail checklist

Every guardrail ships with all of these:

- [ ] The message names the correct alternative, in one line plus a pointer.
- [ ] The check has a test: `RuleTester` for a lint rule, a fixture for a structural test.
- [ ] Existing violations are fixed in the same PR, or listed in an allowlist the check itself enforces, each with a reason.
- [ ] The matching `.ruler` text is cut down to a pointer to the check, tagged `enforced`.
- [ ] No internal ticket id appears in the rule, message, test name or comments (`scripts/check-public-ids.sh` runs in CI).
- [ ] If it is a check rather than an API change, the PR says why an API change could not remove the choice.

## Weekly read-through

Once a week, one reviewer reads three merged agent PRs line by line. Code that
is kept becomes an example that agents copy, so it is worth reading even when
the checks pass.

```bash
pnpm guardrails:sample            # 3 random agent PRs merged in the last 7 days
pnpm guardrails:sample --days 14  # or a longer window
```

An agent PR has the `agent` label (the metrics report will add it), a Claude
Code footer, or a Claude co-author trailer in its body or commits. File each
finding as a guardrail issue, or as cleanup if it is a one-off.

The **Guardrail loop** workflow (`.github/workflows/guardrail-loop.yml`) posts
this sample to its job summary every Monday, and the monthly count on the 1st.
Run either one by hand from the Actions tab.

## Monthly count

```bash
pnpm guardrails:report            # guardrail issues filed and shipped in the last 30 days
pnpm guardrails:report --since 2026-12-01
```

"Filed" counts issues opened in the period. "Shipped" counts issues closed as
completed in the period. Both commands need the GitHub CLI (`gh`), signed in.

## Comment markers

`no-warning-comments` fails lint when a comment starts with `TODO`, `FIXME`, `HACK`,
or `XXX`, including JSDoc. Resolve the work in the change or track it in an issue.
