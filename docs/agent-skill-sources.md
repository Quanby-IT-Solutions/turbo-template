# Agent skill sources

Frontend, motion, Flutter and backend skills copied from other projects, reviewed on 2026-12-24 and 2026-12-25. `scripts/vendored-skills.json` holds the SHA-256 of every file and `scripts/vendored-skills.test.mjs` checks them in CI. Skills that were vendored earlier record their source in their own `SOURCE.md`.

| Skill | Upstream | Version | Revision | License | Runs |
| --- | --- | --- | --- | --- | --- |
| `impeccable` | [pbakaus/impeccable](https://github.com/pbakaus/impeccable) | 4.13.20 | `d2467a4db581015a38ace64c73ed188ce4e1fd00` | Apache-2.0 | Native engine 0.1.55, downloaded on first use |
| `frontend-design` | [anthropics/skills](https://github.com/anthropics/skills) | none | `719bc4d770751e89b8937629f83a2f87bcdef070` | Apache-2.0 | Text only |
| `ui-ux-pro-max` | [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | after 2.15.0 | `96cb393334889490f551333ebbc0257852df712e` | MIT | Python 3, standard library only |
| `vercel-composition-patterns` | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) | 1.0.0 | `18e8440f8e9eebe072fe1617bf19af957e942a97` | MIT, declared without a license file | Text only |
| `playwright-cli` | [microsoft/playwright-cli](https://github.com/microsoft/playwright-cli) | 0.1.27 | `d699ce8a1bab86b75e25caf3c465b821b1ca24a1` | Apache-2.0 | `@playwright/cli` in `packages/e2e-web` |

`frontend-design-quality` and `frontend-browser-review` are written for this repository.

### Motion skills

All of them are text only: Markdown and a license, copied unmodified.

| Skills | Upstream | Revision | License |
| --- | --- | --- | --- |
| `gsap-core`, `gsap-timeline`, `gsap-scrolltrigger`, `gsap-react`, `gsap-performance`, `gsap-plugins`, `gsap-utils` | [greensock/gsap-skills](https://github.com/greensock/gsap-skills) | `aed9cfd3277740755f6bfc1155c7aa645403b760` | MIT |
| `animate`, `choreograph`, `review-animations`, `animation-performance`, `find-animation-opportunities`, `remove-animations`, `improve-animations`, `animation-vocabulary`, `gestures` | [emilkowalski/skills](https://github.com/emilkowalski/skills) | `82d613b20ae1ef6e8c1951232d8f8edabf784f95` | MIT |

Neither repository tags releases, so the pins are commits. `gsap-frameworks` (Vue, Svelte, Nuxt) and the other skills in both repositories were left out: nothing here uses them.

`creative-motion` and `motion-browser-review` are written for this repository, and route to the skills above. `review-animations` can only be started by a person typing `/review-animations`.

### The skills are not the library

The MIT license covers the text of the GSAP skills. The `gsap` and `@gsap/react` packages are separate: the web app installs them from npm for the home page. They have their own terms, the [Standard "No Charge" GSAP License](https://gsap.com/community/standard-license/) (Webflow, last modified 2025-05-30, read 2026-12-24):

- Using GSAP and all its plugins on a website or app is free, commercial work included.
- It is not an open source license. You may not use GSAP in a tool that lets people build animations visually without code in competition with Webflow, and you may not remove its notices.
- It does not mention templates that other companies copy. Listing GSAP as a dependency means each project gets it from npm under those terms. A project with doubts should ask GSAP.

This is a reading, not legal advice. The steps for adding it are in [motion-standards.md](motion-standards.md#adding-the-runtime).

### Flutter skills

Reviewed on 2026-12-25.

| Skill | Upstream | Revision | License | Runs |
| --- | --- | --- | --- | --- |
| `flutter-fix-layout-issues` | [flutter/agent-plugins](https://github.com/flutter/agent-plugins), formerly `flutter/skills` | `4525385100af3536abbe04230bcf2fea265ae56d` | 3-clause BSD | Text only |

`mobile-design-quality`, `flutter-ui-architecture`, `flutter-adaptive-accessibility`, `flutter-motion`, `flutter-performance` and `flutter-device-review` are written for this repository. They reuse `impeccable` and `ui-ux-pro-max` from above.

The Flutter team's repository is official, and listed on [docs.flutter.dev](https://docs.flutter.dev/ai/tools). We took one skill and left the rest:

| Candidate | Decision | Why |
| --- | --- | --- |
| `flutter-fix-layout-issues` | Taken | Short, generic, and nothing of ours covers it |
| `flutter-build-responsive-layout`, `flutter-add-widget-test` | Left out | Samples import `material_ui`, which this app doesn't use. Ours cover the topic with this app's theme and providers |
| `flutter-apply-architecture-best-practices` | Left out | Prescribes `ChangeNotifier` view models and suggests `provider`; this app uses Riverpod, and a test bans `provider` |
| `flutter-setup-declarative-routing` | Left out | GoRouter is already set up; adds `material_ui` |
| `flutter-use-http-package`, `flutter-implement-json-serialization` | Left out | This app uses Dio and Freezed; a test bans `http` |
| `flutter-add-integration-test` | Left out | Adds a package and enables Flutter Driver in the app |
| `flutter-setup-localization`, `flutter-add-widget-preview` | Left out | Useful later: each adds something to the app. Look again when a project wants it |
| [dart-lang/skills](https://github.com/dart-lang/skills) | Left out | Mostly packages and command-line tools. Its mock and checks skills add packages |
| The official plugin and its MCP server | Left out | Installs everything above, a hot reload rule and a server. The server, `dart mcp-server`, ships with the SDK and is worth a separate review |
| [zakariaf/Flutter-Skills](https://github.com/zakariaf/Flutter-Skills) | Left out | MIT and good quality, but one author, 40 skills with their own architecture, and names that clash with ours |
| [kevmoo/dash_skills](https://github.com/kevmoo/dash_skills) | Left out | For Dart package upkeep, not app design |
| Flutter SDK contributor skills | Left out | For working on Flutter itself |

### Backend skills

Reviewed on 2026-12-25.

| Skill | Upstream | Version | Revision | License | Runs |
| --- | --- | --- | --- | --- | --- |
| `supabase-postgres-best-practices` | [supabase/agent-skills](https://github.com/supabase/agent-skills) | 1.1.1, release v0.1.9 | `544bfc56c89afe2b87b20017a59b2c6e9502a1fb` | MIT | Text only |
| `property-based-testing` | [trailofbits/skills](https://github.com/trailofbits/skills) | 1.2.3 | `c8b882174a4a67ef0ff56ea9eb1f02fd62e764e5` | CC BY-SA 4.0 | Text only |

`backend-engineering-quality`, `database-engineering`, `backend-security-review`, `backend-reliability`, `backend-performance` and `backend-verification` are written for this repository. [backend-engineering-standards.md](backend-engineering-standards.md) says what they expect.

CC BY-SA covers the files in that one folder. It asks for credit, and that a changed copy is shared under the same license. The rest of the repository keeps its own terms, as long as the text isn't copied out. This is a reading, not legal advice.

| Candidate | Decision | Why |
| --- | --- | --- |
| [better-auth/skills](https://github.com/better-auth/skills), at `20c9e88a5c007461a703f1c213572b073196113e` | Read, not copied | No license file in any commit, so there is no permission to redistribute. It also suggests a session cookie cache, which delays revocation, and `npx` and MCP steps. Our `better-auth` skill covers the topics in our own words. Look again if they add a license |
| Supabase's general skill, CLI and MCP server | Left out | For the Supabase platform, which this repository doesn't use |
| Trail of Bits: CodeQL, Semgrep and supply chain skills | Left out | They run scanners with wide permissions. Worth a separate review |
| NestJS, authentication and Drizzle packs | Left out | They prescribe NestJS 12, DTO classes, Passport or `@nestjs/drizzle` |
| Redis packs and MCP servers, load testing tools | Left out | Overlap with ours, or add network access and packages |

## Setup

```bash
pnpm install --frozen-lockfile
pnpm ruler:apply
```

Then open a new agent session, so it finds the generated skills. If you cloned this repository before December 2026, read [Old generated skills](#old-generated-skills) first. You also need:

- **Google Chrome** for `playwright-cli`.
- **Python 3** for `ui-ux-pro-max`. Without it the search does not run.
- **Network access once** for `impeccable`. Its launcher downloads the engine for macOS, Linux or Windows into `~/.impeccable`. Without the engine the written guidance still works, but context loading, the detector and its screenshots do not.

## What the review found

- **`impeccable`** runs a native program. The launcher refuses a download whose SHA-256 differs from `engine-checksums.txt`. The release has no build attestation, and the macOS file is not signed by an identified developer, so you are trusting that repository. Usage data is sent only after a person says yes; `.impeccable/config.json` turns it off for everyone, along with update checks and edit hooks. A new visual concept can still ask impeccable.style for ideas, unless `IMPECCABLE_OFFLINE=1` is set. The files for its live mode are present but not used.
- **`ui-ux-pro-max`** reads local files. It writes only with `--persist`, `--preview` or `--output-dir`.
- **`playwright-cli`** can run code in a page and attach to a real browser. We removed the line that approved its commands in advance. It brings its own Playwright, a 1.67 alpha, next to the 1.64 that runs the tests. The two do not share a version.
- **The GSAP skills** have no scripts. They tell agents to run `npm install`, to recommend GSAP for any animation, and in one sample to stop every ScrollTrigger on the page. The overrides replace all three.
- **The Emil Kowalski skills** have no scripts. `improve-animations` writes plan files where our Markdown check forbids them, and its `execute` step opens the restricted skill's standards, so the overrides rule out both. Some pages point to skills we did not copy.
- **`flutter-fix-layout-issues`** has no scripts and no network use. Its description mentions MCP tools, but the steps work without them.
- **`review-animations`** is restricted by `disable-model-invocation: true`, which Claude Code enforces. Another agent may ignore that line; there the rule in `.ruler/OVERRIDES.md` is only an instruction.
- **`supabase-postgres-best-practices`** has no scripts. Some examples change server settings, use session locks that leak through a pool, or assume Supabase roles. The overrides replace them.
- **`property-based-testing`** has no scripts. We left out the plugin's evals, which do. Its header sets `effort: low` and asks for no tools. Its samples are in Python.
- Repository rules for all of them are in `.ruler/OVERRIDES.md`.

## Update a skill

1. Pick a release or commit. Fetch it into a temporary folder, not into this repository, and don't run its installer.
2. Read the diff from the pinned revision: instructions, scripts, network use, permissions and license.
3. Replace the folder under `.ruler/skills/`, keep our `SOURCE.md`, and apply the change it lists. For `playwright-cli`, change the package version too.
4. Update the revision here and in `SOURCE.md`, and the hashes in `scripts/vendored-skills.json`.
5. Run `node --test scripts/vendored-skills.test.mjs`, `pnpm ruler:apply` and a small task that uses the skill.

The two motion repositories move as sets: update every folder from one repository to the same commit, and read again whatever the overrides rule out.

## Old generated skills

Ruler lists the folders it manages in `.ruler-managed.json` and leaves any other folder alone. Folders made by an older Ruler are not on that list, so **`pnpm ruler:apply` succeeds and never updates them**, and agents keep reading old guidance. A folder can also match today and go stale at the next change. List the ones Ruler doesn't manage:

```bash
for dir in .claude .agents .cursor .gemini .windsurf .github; do
  for skill in $(ls .ruler/skills); do
    grep -q "\"$skill\"" "$dir/skills/.ruler-managed.json" || echo "$dir/skills/$skill"
  done
done
```

Move each folder it prints somewhere else, run `pnpm ruler:apply`, and check that the list is empty. A fresh clone is not affected.

## Remove the backend skills

Delete the eight folders named under Backend skills from `.ruler/skills/`, their two entries in `scripts/vendored-skills.json`, the backend tests beside it, `docs/backend-engineering-standards.md`, and their mentions in `.ruler/`, `README.md` and `docs/`. Remove `skills:` and the skill names from the agents in `.claude/agents/`. Then run `pnpm ruler:apply`.

## Remove the mobile skills

Delete the seven folders named under Flutter skills from `.ruler/skills/`, the entry in `scripts/vendored-skills.json`, `docs/mobile-design-standards.md`, and their mentions in `.ruler/`, `README.md` and `docs/`. In `scripts/vendored-skills.test.mjs`, lower the count of text-only skills. Remove `skills:` and the skill names from `.claude/agents/flutter-expert.md`. Then run `pnpm ruler:apply`.

## Remove the motion skills

Delete the folders in the motion table, `creative-motion` and `motion-browser-review` from `.ruler/skills/`. Delete their entries in `scripts/vendored-skills.json`, the two motion tests beside it, `docs/motion-standards.md`, and their mentions in `.ruler/`, `README.md`, `docs/` and `.claude/agents/web-frontend-developer.md`. Then run `pnpm ruler:apply`.

## Remove the frontend skills

Delete their folders under `.ruler/skills/`, `scripts/vendored-skills.*`, `.impeccable/` and `packages/e2e-web/.playwright/`. Run `pnpm -F @repo/e2e-web remove @playwright/cli`, remove the mentions in `.ruler/`, `README.md` and `.claude/agents/web-frontend-developer.md`, and run `pnpm ruler:apply`.
