# Web motion standards

How to build motion in `apps/web` when a project asks for it. The `creative-motion` skill has the workflow and `motion-browser-review` has the browser checks.

**Status: in use on `/`.** The home page added `gsap` 3.15.1, `@gsap/react` 2.1.2 and `apps/web/core/motion/`. Reuse them; they work with React Compiler. There are still no motion tokens in `globals.css`: the home page scopes its values in `apps/web/features/home/landing.css`.

## Values

Starting points, to be tuned on a recording. Add a value to `globals.css` when a second screen needs it. Until then, scope it to the page.

Interface feedback, in CSS:

| Proposed token         | Value                             | For                                              |
| ---------------------- | --------------------------------- | ------------------------------------------------ |
| `--motion-press`       | 120ms                             | Press, hover, color                              |
| `--motion-state`       | 200ms                             | A control, menu or panel changing state          |
| `--motion-scene`       | 700ms                             | One entrance on a page that is meant to persuade |
| `--motion-ease-out`    | `cubic-bezier(0.23, 1, 0.32, 1)`  | Entering, answering                              |
| `--motion-ease-in-out` | `cubic-bezier(0.77, 0, 0.175, 1)` | Moving on screen                                 |
| `--motion-distance`    | 8px                               | How far interface elements travel                |
| `--motion-stagger`     | 40ms                              | Between items of one group, six items at most    |

Scroll scenes, as constants beside the scene code:

| Value        | Default                          | For                                                |
| ------------ | -------------------------------- | -------------------------------------------------- |
| Scrub easing | `none`                           | Anything whose position means something            |
| Scrub lag    | 0.4s                             | Depth layers only                                  |
| Longest hold | 2 viewport heights               | Any held scene                                     |
| Parallax     | 10 to 25% of the viewport height | How far a layer lags. Less than 10% is not noticed |
| Overlap      | 25%                              | How much a step overlaps the one before            |

Intensity by mode, as defined in `frontend-design-quality`:

| Mode                 | May use                | Reduced motion                                   |
| -------------------- | ---------------------- | ------------------------------------------------ |
| Persuade, Experience | Everything above       | Finished state. Color and opacity feedback stays |
| Operate              | Press and state values | The state changes instantly                      |
| Read                 | Press value            | No motion                                        |

## Adding the runtime

Done for this template. The steps below are for a project that removed it, or for an update.

A simple scroll-linked effect may only need a CSS scroll timeline; see step 2 of `creative-motion`. GSAP needs the user's approval, because it adds weight and has its own license. ScrollTrigger and the other plugins are inside the `gsap` package; they are not separate packages.

1. Read the [Standard "No Charge" GSAP License](https://gsap.com/community/standard-license/) again; it can change. What it said when these skills were reviewed is in [agent-skill-sources.md](agent-skill-sources.md#the-skills-are-not-the-library).
2. Pick a version, read its release notes, and pin it exactly. On 2026-12-24 the current ones were `gsap` 3.15.1 and `@gsap/react` 2.1.2, which accepts React 17 and later.
3. Add them to the web app only:

   ```bash
   pnpm -F @repo/web add --save-exact gsap@<version> @gsap/react@<version>
   pnpm lint:ws
   pnpm install --frozen-lockfile
   ```

   Use the workspace catalog only if a second workspace needs them.

4. Check the page weight with `pnpm -F @repo/e2e-web perf bundle`. Load GSAP only on routes that use it, and after the page: `features/home/components/landing-motion-loader.tsx` shows how, including what happens when the file never arrives.

Lenis, ScrollSmoother, Motion and Three.js are not part of this. Each needs its own reason, license check and approval.

## Where the code goes

| Part       | Place                               | Owns                                                                       |
| ---------- | ----------------------------------- | -------------------------------------------------------------------------- |
| GSAP setup | `apps/web/core/motion/gsap.ts`      | Registering plugins once, in the browser. Nothing else imports `gsap`      |
| Scene hook | `apps/web/core/motion/use-scene.ts` | `useGSAP`, `gsap.matchMedia`, one scene per frame, reduced motion, cleanup |
| A scene    | `apps/web/features/<name>/`         | One small client component and its timeline                                |
| The page   | Server components                   | Content and semantics. It is complete without the scene                    |

This keeps `effects/no-effect-outside-core` and `timers/no-raw-timer` as they are: the lifecycle lives in `core`, and features call a named hook.

A scene lives as long as its component. It is created before paint, rebuilt when a dependency or media condition changes, and reverted on unmount. It stops only its own triggers.

If the script is slow, blocked or fails, or the GPU is missing, the reader gets the finished static page. The full rules are in `.ruler/skills/creative-motion/references/scene-rules.md`, and the storyboard is beside them.

## Gates for a motion change

Accessibility aims for WCAG 2.2 AA. These come from its criteria:

- Motion that starts by itself and lasts over five seconds, beside other content, can be paused, stopped or hidden (2.2.2).
- Nothing flashes more than three times a second (2.3.1).
- Focus is visible and never trapped, the keyboard reaches everything, and content works at 200% zoom and 320px wide (2.4.7, 2.1.2, 2.1.1, 1.4.4, 1.4.10).
- Reading order makes sense without the visual layout (1.3.2), and pointer targets are at least 24px (2.5.8).

These are stricter than AA, and are ours:

- `prefers-reduced-motion` removes movement, parallax, holding and scrubbing, at load and when it changes. WCAG asks for this only at AAA (2.3.3).
- Text is never hidden while waiting for a script.
- No scroll hijacking, custom cursor, or canvas-only content.

Performance:

- Measure with a slowed CPU. A fast laptop hides work that blocks a phone, such as `getPointAtLength` in a loop: calculate fixed shapes instead.
- Use the budgets in `packages/e2e-web/perf/budgets.json`. Don't raise one just to pass.
- Aim for LCP up to 2.5s, CLS up to 0.1 and INP up to 200ms at the 75th percentile of real visits. A lab run can't show that they are met.
- Compare with the same page without motion: route JavaScript, LCP, CLS, main-thread work and frame times. State the machine, browser, throttling and number of runs.

Browser evidence follows `motion-browser-review`: the eight widths in `frontend-browser-review`, scene progress both ways, recordings, reduced motion, no JavaScript, and cleanup after repeated navigation.
