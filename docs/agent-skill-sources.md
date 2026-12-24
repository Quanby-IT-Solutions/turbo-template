# Agent skill sources

Frontend skills copied from other projects, reviewed on 2026-12-24. `scripts/vendored-skills.json` holds the SHA-256 of every file and `scripts/vendored-skills.test.mjs` checks them in CI. Skills that were vendored earlier record their source in their own `SOURCE.md`.

| Skill | Upstream | Version | Revision | License | Runs |
| --- | --- | --- | --- | --- | --- |
| `impeccable` | [pbakaus/impeccable](https://github.com/pbakaus/impeccable) | 4.13.20 | `d2467a4db581015a38ace64c73ed188ce4e1fd00` | Apache-2.0 | Native engine 0.1.55, downloaded on first use |
| `frontend-design` | [anthropics/skills](https://github.com/anthropics/skills) | none | `719bc4d770751e89b8937629f83a2f87bcdef070` | Apache-2.0 | Text only |
| `ui-ux-pro-max` | [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | after 2.15.0 | `96cb393334889490f551333ebbc0257852df712e` | MIT | Python 3, standard library only |
| `vercel-composition-patterns` | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) | 1.0.0 | `18e8440f8e9eebe072fe1617bf19af957e942a97` | MIT, declared without a license file | Text only |
| `playwright-cli` | [microsoft/playwright-cli](https://github.com/microsoft/playwright-cli) | 0.1.27 | `d699ce8a1bab86b75e25caf3c465b821b1ca24a1` | Apache-2.0 | `@playwright/cli` in `packages/e2e-web` |

`frontend-design-quality` and `frontend-browser-review` are written for this repository.

## Setup

```bash
pnpm install --frozen-lockfile
pnpm ruler:apply
```

Then open a new agent session, so it finds the generated skills. You also need:

- **Google Chrome** for `playwright-cli`.
- **Python 3** for `ui-ux-pro-max`. Without it the search does not run.
- **Network access once** for `impeccable`. Its launcher downloads the engine for macOS, Linux or Windows into `~/.impeccable`. Without the engine the written guidance still works, but context loading, the detector and its screenshots do not.

## What the review found

- **`impeccable`** runs a native program. The launcher refuses a download whose SHA-256 differs from `engine-checksums.txt`. The release has no build attestation, and the macOS file is not signed by an identified developer, so you are trusting that repository. Usage data is sent only after a person says yes; `.impeccable/config.json` turns it off for everyone, along with update checks and edit hooks. A new visual concept can still ask impeccable.style for ideas, unless `IMPECCABLE_OFFLINE=1` is set. The files for its live mode are present but not used.
- **`ui-ux-pro-max`** reads local files. It writes only with `--persist`, `--preview` or `--output-dir`.
- **`playwright-cli`** can run code in a page and attach to a real browser. We removed the line that approved its commands in advance. It brings its own Playwright, a 1.67 alpha, next to the 1.64 that runs the tests. The two do not share a version.
- Repository rules for all of them are in `.ruler/OVERRIDES.md`.

## Update a skill

1. Pick a release or commit. Fetch it into a temporary folder, not into this repository, and don't run its installer.
2. Read the diff from the pinned revision: instructions, scripts, network use, permissions and license.
3. Replace the folder under `.ruler/skills/`, keep our `SOURCE.md`, and apply the change it lists. For `playwright-cli`, change the package version too.
4. Update the revision here and in `SOURCE.md`, and the hashes in `scripts/vendored-skills.json`.
5. Run `node --test scripts/vendored-skills.test.mjs`, `pnpm ruler:apply` and a small task that uses the skill.

## Remove the frontend skills

Delete their folders under `.ruler/skills/`, `scripts/vendored-skills.*`, `.impeccable/` and `packages/e2e-web/.playwright/`. Run `pnpm -F @repo/e2e-web remove @playwright/cli`, remove the mentions in `.ruler/`, `README.md` and `.claude/agents/web-frontend-developer.md`, and run `pnpm ruler:apply`.
