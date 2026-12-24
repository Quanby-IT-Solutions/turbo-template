---
name: motion-browser-review
description: Checks web animation in a real browser and records evidence of the motion itself, not only screenshots. Use after building or changing an animation in apps/web, for scroll scenes, pinning, parallax, scrubbed timelines, entrances and reduced motion, and when asked whether an animation is smooth, reversible or accessible.
---

# Motion browser review

Extends `frontend-browser-review`: load that too for widths, themes and console errors. Use its `playwright-cli` session and the tests in `packages/e2e-web`. Don't add a Playwright configuration.

This is the repository's own checklist, and it works without `/review-animations`, which only a person can start. Mention that they can, and say in the report whether it ran.

If there is no rendered motion to look at, as in a plan, say that nothing was checked. Never fill in a result from reading code.

## 1. Watch it

Open the page with a GPU (`playwright-cli open` uses Chrome). For each storyboard scene:

- Capture 0, 25, 50, 75 and 100% of its range going down, then the same points coming back up. The two sets must match.
- Record it: `video-start`, scroll in small steps with `mousewheel`, `video-stop`. One slow pass, one fast, one in reverse.
- Look at the frames. Does the lead element lead? Is anything half-hidden at rest? Does a held scene enter and release without a jump?

## 2. Try to break it

| Try | Expect |
| --- | --- |
| Reload in the middle of a scene | The same state, no flash of the start |
| `#anchor` into and past a held scene | Lands on the heading, below any sticky header |
| Back and forward | Scroll position restored, scene in step |
| Resize and rotate across the breakpoint mid-scene | Clean switch, no leftover spacer or inline styles |
| Tab, Space, Page Down and arrows through the scene | Focus visible, never trapped, order matches reading |
| Emulated touch, and 200% zoom | Everything reachable, nothing cut off |
| Leave the page and return ten times | The number of ScrollTriggers does not grow |
| Press a control mid-animation | It answers at once |
| Block or disable the script | Content complete and readable |

Measure real scrolling. Playwright scrolls an element into view before it clicks, which can look like a scroll restoration bug.

## 3. Reduced motion

Set it before load, and again while the page is open (`set-reduced-motion reduce`). No movement, holding, parallax or scrubbing. All text, state and controls remain. If the page has its own switch, test both.

## 4. Measure

- Page weight: `pnpm -F @repo/e2e-web perf bundle`, against the same page without motion. Don't raise a budget to pass.
- LCP, CLS and INP where measurable, on a production build, five runs, with the throttling stated.
- Frame times during a scripted scroll through each scene, at normal speed and with a 4x CPU slowdown. Give the median, the 95th percentile and the worst, and name the machine.

Good is LCP up to 2.5s, CLS up to 0.1 and INP up to 200ms at the 75th percentile of real visits. These are lab numbers, so they don't prove that. "60fps" needs a trace behind it.

## 5. Keep a test

Assert what motion does, not how it looks: a trigger's progress at a scroll position, the active step's attribute, no transform under reduced motion, the trigger count after navigation. Wait with `expect.poll`, not sleeps. No pixel comparisons.

Add or update the feature-map entry and run `pnpm app:prove <feature-id>`.

## 6. Report

Fill in [references/motion-report.md](references/motion-report.md). Keep evidence under `.artifacts/`, with no private data.
