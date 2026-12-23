# @quanby-it-solutions/eslint-config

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

## Using the presets in your project

The three presets are published to GitHub Packages:
`@quanby-it-solutions/eslint-config`, `@quanby-it-solutions/prettier-config` and
`@quanby-it-solutions/tsconfig`. They expect the template's layout: a pnpm
workspace with `apps/web`, `apps/backend` and `packages/*`.

GitHub Packages asks for a token even for public packages. Add this `.npmrc` to
the project root and set `NODE_AUTH_TOKEN` to a token with `read:packages`:

```ini
@quanby-it-solutions:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
```

In GitHub Actions, give the job `packages: read` and pass
`NODE_AUTH_TOKEN: ${{ secrets.GITHUB_TOKEN }}` to the install step. If the
Docker build installs dependencies, pass the token as a build secret, never as
a build argument.

```ts
import { appConfig, restrictEnvAccess } from "@quanby-it-solutions/eslint-config/next"
```

### First move from the copied `tooling/` folders

A project created from the template has its own copies. To switch:

1. Delete `tooling/eslint`, `tooling/prettier` and `tooling/typescript`.
2. Replace each `"@repo/eslint-config": "workspace:*"` (and the other two) with
   `"@quanby-it-solutions/eslint-config": "^1.0.0"`, and rename the imports,
   `extends` and `"prettier"` fields to match.
3. Copy `type-safety-allowlist.json` from the template and keep only the files
   your project still has.
4. If you added packages, allow them in the app that imports them:

```js
{ rules: { "boundaries/workspace-imports": ["error", { allow: { "apps/web": ["@repo/billing"] } }] } }
```

5. Give every install a token, or it fails with 401:
   - **GitHub Actions:** store a `read:packages` token as the `NPM_TOKEN` secret
     and pass `NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}` to each
     `pnpm install`. The shared quality gate does this in its `verify` job only.
     Its e2e job installs without a token, so update the gate
     (`Quanby-IT-Solutions/.github`) before switching.
   - **Docker:** in both app Dockerfiles, copy `.npmrc` next to the lockfile
     before the install and mount the token for that step only, then pass
     `--secret id=npm_token,env=NODE_AUTH_TOKEN` to `docker build`:

```dockerfile
COPY .npmrc ./
RUN --mount=type=secret,id=npm_token \
  NODE_AUTH_TOKEN="$(cat /run/secrets/npm_token)" pnpm install --frozen-lockfile
```

6. Run `pnpm lint` and follow the upgrade note below.

`pnpm guardrails:sample`, `guardrails:report` and the metrics report use scripts
that stay in the template repository.

## Upgrading

1. Read the changelog entries between your version and the new one.
2. Bump the version and run `pnpm lint`.
3. For each new error, fix it. The message names the alternative.
4. What you cannot fix now, allowlist. In the workspace that fails:

```bash
pnpm exec eslint --suppress-all .
pnpm exec prettier --write eslint-suppressions.json
```

This records today's violations in `eslint-suppressions.json`; commit it.
New violations still fail. As you fix old ones, run
`pnpm exec eslint --prune-suppressions .`, then format the file again, so it
only shrinks.
A test file that cannot type a value goes in `type-safety-allowlist.json`
with a reason instead.

## Versioning

The three packages follow semantic versioning.

| Change                                                                      | Release |
| --------------------------------------------------------------------------- | ------- |
| Lint, format or typecheck can fail on something new: an error or a warning, | Major   |
| a new restriction, a different format option, a stricter TypeScript flag    |         |
| A new export or option that cannot fail an existing project                 | Minor   |
| A fix that reports the same or less                                         | Patch   |

Plugin versions are pinned exactly, so updating one is a preset release.

`released-rules.json` records the three presets as released, and
`release-rules.test.mjs` fails when they differ from it.
`node tooling/eslint/release-rules.mjs --write` refuses a change without a new
version, and a new ESLint rule without a major one. It cannot tell whether a
custom rule now catches more, or whether a Prettier or TypeScript change can
fail a project: a reviewer marks those.

To release: bump `version` in the packages that changed, add a changelog entry,
run `--write`, merge to `dev`, then run the **Publish presets** workflow.

## Proposing a guardrail from your project

[File a Guardrail issue](https://github.com/Quanby-IT-Solutions/turbo-template/issues/new?template=guardrail.yml)
and name your project. It is built here first, then reaches you in a release.

## Changelog

### 1.0.0

First published release: the `next`, `nest` and `pkg` presets and their custom
rules.
