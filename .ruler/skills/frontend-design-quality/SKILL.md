---
name: frontend-design-quality
description: Repository workflow for web UI quality. Use when creating, styling, redesigning, refactoring or auditing React or Next.js UI in apps/web, including pages, components, forms, dashboards and landing pages. Routes to the right design skill, sets the design direction, and defines what counts as done.
---

# Frontend design quality

This skill decides the order of work and which other skill to load. It does not repeat them.

When instructions conflict, follow this order: security, privacy, accessibility and correct behavior; approved requirements; the approved brand and design system; enforced repository rules; the design direction for this task; specialized skills; inspiration.

## 1. Read first

- `.ruler/AGENTS.md`, `.ruler/web-rules.md` and `.ruler/tailwind.md`.
- The requirements for the feature, and the code of the screen you will change.
- `docs/frontend-design-system.md`, the tokens in `apps/web/core/styles/globals.css`, and the primitives in `apps/web/core/components/ui`.
- `docs/PRODUCT.md` and `docs/DESIGN.md` when the project has them.

## 2. Load only what the task needs

| Task | Skill |
| --- | --- |
| Any UI implementation | `nextjs-app-router` and `tailwind-shadcn` |
| Refine, critique, audit, polish or adapt a screen | `impeccable` |
| A new creative concept, mostly marketing pages | `frontend-design` for the concept, then `impeccable` to refine it |
| A specific design question: palette, font pairing, chart, UX rule | `ui-ux-pro-max` search |
| Reusable component APIs, boolean props, compound components | `vercel-composition-patterns` |
| React or Next.js performance | `vercel-react-best-practices` |
| Data on the screen | `tanstack-query-orpc` |
| Proof in a browser | `frontend-browser-review` |
| Scroll scenes, timelines, parallax, anything beyond a simple transition | `creative-motion`, which routes to the motion skills |

One skill leads the visual direction at a time. Read `.ruler/OVERRIDES.md` before running a command from a vendored skill.

## 3. Set the direction before writing UI

Write down, in a few lines: the page's goal, who uses it, their top tasks, the order of information, the mode, and a design direction that comes from this brief.

Choose the mode by purpose, not by path:

- **Persuade**: marketing and landing pages. `/` by default. Bespoke composition and scoped tokens are fine.
- **Operate**: sign-in, dashboards, forms and other tasks. Precision and familiar patterns. Use the existing primitives.
- **Read**: privacy, documentation, articles. Comprehension first.
- **Experience**: showcases.

An existing product keeps its brand. Do not rebrand, or restructure routes, unless the task asks for it. Ask when the brief leaves a brand decision open.

## 4. Choices need a reason

These are defaults that make pages look generated. Use one only when the brief gives a reason, and say what it is: purple gradient heroes, grids of identical cards, icons that carry no meaning, pills everywhere, blur and glass effects, the same fade-up on every section, one radius and shadow on everything, stock visuals, and filler copy. No color, gradient, card, serif or animation is banned.

## 5. Build within the system

- Use semantic tokens for color, type, spacing, shape, elevation and state. A new value that will be reused becomes a token in `globals.css`. Do not add a Tailwind config or a second token file.
- Primitives are shadcn `base-nova` on `@base-ui/react`. Do not use Radix APIs. Icons are Hugeicons.
- Shared components go in `core/components`, feature UI in `features/<name>`. Lint enforces the rest: thin routes, no barrels, kebab-case, effects and timers in `core`, typed API calls.
- React Compiler is on. Do not add memoization by habit.
- Get the static, responsive, accessible composition right before adding motion. Honor `prefers-reduced-motion`. Simple transitions stay in CSS; for more, `creative-motion` takes over.
- Design loading, empty, error, disabled and success states, not only the full one.
- Use real content, or label samples as samples. Do not invent customers, numbers, or legal or compliance claims.

## 6. Check it

For a new screen or a redesign, load `impeccable` and run its `audit` on the result, plus `critique` when the screen is meant to persuade. Fix what is real, and say what you rejected and why. Skip this for a small fix.

Go through [references/frontend-review-checklist.md](references/frontend-review-checklist.md), then load `frontend-browser-review` and look at the running page. A passing build or a code review does not show that a screen looks right.

## 7. Report

State the skills you loaded, the mode and direction, files touched, widths and interactions checked, screenshot paths, contrast and accessibility results, commands with their results, failures, and what you did not test. Never list a check you did not run.
