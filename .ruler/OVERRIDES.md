# Vendored skill overrides

**Not enforceable** — Translate upstream commands to this workspace's package manager. The translation depends on the working directory and whether the binary is already installed.

| Upstream example | Workspace command |
| --- | --- |
| `npm install` | `pnpm install` |
| `npm ci` | `pnpm install --frozen-lockfile` |
| `npm install <dependency>` | `pnpm add <dependency>` (use `-F @repo/<name>` for a workspace) |
| `npm test` or `npm run <script>` | `pnpm test` or `pnpm <script>` |
| `npm test -- --coverage` | `pnpm test:cov` |
| `npm run lint -- --fix` | `pnpm lint:fix` |
| `npm test <path>` | Run the workspace's test runner directly, for example `pnpm -F @repo/web exec vitest run <path>` or `pnpm -F @repo/backend exec jest --runTestsByPath <path>`. Use paths relative to the workspace. |
| `npm audit` | `pnpm audit` |
| `npm run <script> --workspace <name>` | `pnpm -F @repo/<name> <script>` |
| `npx <tool>` | `pnpm dlx <tool>` for a one-off binary or `pnpm exec <tool>` for an installed binary |

**Not enforceable** — Follow the repo's `.ruler/*.md` guidance whenever a vendored skill conflicts with it. Keep the vendored files identified by `SOURCE.md` unchanged. Resolving conflicts and maintaining upstream provenance need review.

## Frontend design skills

**Not enforceable** — These rules replace the vendored defaults. `frontend-design-quality` decides which skill to load.

- **`impeccable`**
  - Run the launcher from the repository root and name the app: `.claude/skills/impeccable/scripts/impeccable context --target apps/web/app/<route>/page.tsx`. From another folder it misses `.impeccable/config.json`, which turns off telemetry, update checks and hooks.
  - The first run downloads its engine. If that is not allowed, use the skill's own fallback: read the context files directly, and say that the engine checks did not run.
  - Project context lives in `docs/PRODUCT.md` and `docs/DESIGN.md`. Create them only in a project built from this template, from confirmed facts. Don't write them to the root; the Markdown check rejects it.
  - Set `IMPECCABLE_OFFLINE=1` to keep new-work's concept roll off the network.
  - Don't run `install`, `update`, `link`, `hooks on`, `live`, `generate` or `overdrive`, or sign in, unless the user asks for that command.
- **`ui-ux-pro-max`**
  - Needs Python 3. Run `python3 .claude/skills/ui-ux-pro-max/scripts/search.py "<query>" --domain <domain>` from the root. If Python is missing, say so; don't install it.
  - Results are suggestions. Don't use `--persist` or `--force`, or adopt a generated palette, without approval. Its step "REQUIRED for new pages" does not apply here.
  - Skip its GSAP presets and any advice to add a package.
- **`playwright-cli`**: replace `playwright-cli` with `pnpm -s -F @repo/e2e-web exec playwright-cli`. Don't install it globally, attach to a personal browser, or save a signed-in state outside `.artifacts/`.
- **`vercel-composition-patterns`**: keep direct imports and existing component boundaries. React Compiler is on.
- **`frontend-design`**: use it for a new concept, never to restyle an existing brand.

## Motion skills

**Not enforceable** — `creative-motion` decides which of these to load. These rules replace the vendored defaults.

- **GSAP skills (`gsap-*`)**
  - They recommend GSAP for any animation. Here CSS comes first; `creative-motion` says when GSAP is worth it.
  - The skills are not the library. Don't run their `npm install`: `gsap` and `@gsap/react` need approval and the steps in `docs/motion-standards.md`.
  - Import GSAP only in `apps/web/core/motion/`. Their samples that use `useEffect` or import it in a component don't apply to `features/` or `app/`.
  - Ignore the sample that kills every ScrollTrigger. Stop only what the scene created.
  - ScrollSmoother, `scrollerProxy` and `normalizeScroll` stay off: scrolling is native. Remove `markers` and GSDevTools before finishing.
  - Links to `gsap-frameworks` do not apply. This is React only.
- **Emil Kowalski's skills**
  - `review-animations` is started by a person typing `/review-animations`. Don't start it, and don't read its files to imitate it. Use `motion-browser-review`.
  - `improve-animations` reports in the conversation. Don't create `plans/` or `animation-plans/`: the Markdown check rejects them. Don't use its `execute` variant, which opens the restricted skill's standards.
  - `find-animation-opportunities` only proposes. `remove-animations` edits code, so list what it would remove first, unless the user asked for the removal.
  - Some examples use Motion, Radix, Vaul or a Tailwind config. Translate them to CSS, Base UI and the tokens in `globals.css`. Don't install those packages.
  - `pick-ui-library`, `animate-expo` and other skills they mention are not installed. Where one says to stop and read `pick-ui-library`, use the existing shadcn primitives.
  - Duration limits apply to interface feedback, not to scroll-linked scenes.

## Mobile skills

**Not enforceable** — `mobile-design-quality` decides which skill to load for `apps/mobile`. These rules apply when a shared skill is used on Flutter.

- **`impeccable`**
  - Name a Dart file: `.claude/skills/impeccable/scripts/impeccable context --target apps/mobile/lib/<path>.dart`. It recognizes Flutter and loads its iOS and Android references.
  - Use its design principles, `ios.md`, `android.md`, `adapt.native.md` and `audit.native.md`. Their SwiftUI, Compose and SF Symbols advice describes intent; translate it to Flutter widgets.
  - Its detector, `shot`, `live` and browser tools read web pages. Don't run them on Flutter, and say that those checks did not run.
  - If it asks for `docs/PRODUCT.md`, the rule above holds: create it only from facts a person confirmed. Otherwise continue from the code.
- **`ui-ux-pro-max`**: add `--stack flutter` for Flutter guidance. Ignore rows that suggest Provider or BLoC; Riverpod is the choice here. Its `ux` results mix web and mobile, so translate or drop web advice.
- **`flutter-fix-layout-issues`**
  - It mentions MCP tools. They are not installed; read the exception from `flutter test` or `flutter run`.
  - Its `SizedBox` fix for unbounded height must not fix the height of text. Check the result at 2x text size.
- **Other Flutter guides** that import `package:material_ui`, or add `provider`, `http` or `flutter_driver`, don't fit this app. Translate them, and don't add the package.
