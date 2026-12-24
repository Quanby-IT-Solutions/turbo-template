---
name: frontend-browser-review
description: Checks web UI in a real browser and records evidence. Use for UI review, visual QA, responsive checks, keyboard and interaction testing, or before finishing any visible change in apps/web. Uses the repository's Playwright setup and app:prove.
---

# Frontend browser review

Look at the running page, use it, and keep evidence. The repeatable tests in `packages/e2e-web` stay the source of truth; do not add another Playwright configuration.

## Start

The web app is at `http://localhost:3001`, or `BASE_URL`. Port 3000 is the API, not the web app. Start both with `pnpm dev`. Signed-in pages also need Postgres and seeded users (see README).

If a service is missing, check the pages that work without it, such as `/`, `/login`, `/register` and `/privacy`, and report the rest as blocked. Never report a check you could not run as passed.

## Choose the tool

| Need | Tool |
| --- | --- |
| Proof of a mapped journey | `pnpm app:prove <feature-id>`; ids are in `packages/e2e-web/feature-map.ts` |
| Look around, try widths, inspect state | `playwright-cli`, below |
| A check that must keep passing | A test in `packages/e2e-web/tests` |

Add a feature-map entry only for a real change in web behavior.

Name the session after your task. Agents working at the same time would otherwise drive the same browser.

```bash
pnpm -s -F @repo/e2e-web exec playwright-cli -s=<task> open http://localhost:3001/
pnpm -s -F @repo/e2e-web exec playwright-cli -s=<task> resize 390 844
pnpm -s -F @repo/e2e-web exec playwright-cli -s=<task> screenshot
pnpm -s -F @repo/e2e-web exec playwright-cli -s=<task> close
```

Every command in the `playwright-cli` skill works after that prefix. It opens an isolated Chrome profile and writes to `.artifacts/playwright-cli/`, which is ignored. `--filename` is relative to `packages/e2e-web`, so write `--filename=../../.artifacts/playwright-cli/<name>.png`. Do not attach to a person's own browser, and always close the session.

## Check

1. **Widths**: 1440, 1280, 1024, 768, 430, 390, 360 and 320. At each one compare `document.documentElement.scrollWidth` with `innerWidth`, then open the screenshot and look at it.
2. **States**: signed out and signed in where the page differs; loading, empty, error, disabled and success. Use `route` to force a failure.
3. **Interaction**: navigation, menus, forms and dialogs. Use Tab, Shift+Tab, Enter and Escape. Focus stays visible and returns after a dialog closes. Nothing depends on hover alone.
4. **Structure**: one `h1`, ordered headings, landmarks and names, read from the snapshot.
5. **Themes and motion**: light, dark and `set-reduced-motion reduce`.
6. **Errors**: `console error`, uncaught exceptions, and failed `requests`. Say which ones existed before your change.
7. **Overlays**: menus, dialogs and toasts are not clipped and do not hide the main action.

Compare against stored screenshots only when a baseline was approved, on the same system, browser and fonts.

## Limits to state

- axe-core is not installed. If it is approved later, a clean result still does not prove WCAG conformance.
- Resizing a desktop browser is not a phone. Report real devices, screen readers and other browser engines as not tested unless you used them.

## Protect data

Use seeded local accounts. Never put credentials in a command, a screenshot or a report. Do not commit screenshots, traces or saved sessions.

## Report

List the pages, widths, states and interactions checked, the evidence paths, each finding with its severity, and what was blocked or not tested. Fix what your change caused, then check again.
