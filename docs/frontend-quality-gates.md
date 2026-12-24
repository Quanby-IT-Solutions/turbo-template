# Frontend quality gates

What a web UI change must pass, and who can say that it did. The `frontend-design-quality` and `frontend-browser-review` skills carry out this process.

| Gate | Checked by | Command or evidence |
| --- | --- | --- |
| Repository rules: thin routes, boundaries, naming, effects, typed API calls | Automated, in CI | `pnpm -F @repo/web lint` |
| Types | Automated, in CI | `pnpm -F @repo/web typecheck` |
| Every page has a mapped journey | Automated, in CI | `pnpm -F @repo/e2e-web test:feature-map` |
| Mapped journeys still work | Automated, in CI for changed features | `pnpm app:prove <feature-id>` |
| Performance budgets | Automated, in CI | Performance job |
| Vendored skills are the reviewed files | Automated, in CI | `node --test scripts/vendored-skills.test.mjs` |
| No horizontal overflow, 320 to 1440 pixels | Agent or person, in a browser | Widths and screenshots in the report |
| Keyboard use, focus and dialogs | Agent or person, in a browser | Steps and result in the report |
| Contrast in both themes | Agent or person | Measured pairs in the report |
| Loading, empty, error, disabled and success states | Agent or person, in a browser | Screenshots |
| Zoom to 200% and reflow at 400% | Person, or an agent that states its method | Report |
| Screen reader | Person | Report, or "not tested" |
| Real phone and other browser engines | Person | Report, or "not tested" |
| The design fits the brief and the brand | Person | Review approval |

## Rules

- A build, a lint pass or a code review does not show that a screen looks right.
- An automated accessibility scan finds some problems. It does not establish WCAG 2.2 AA conformance. No scanner is installed in this repository.
- "Not tested" is an acceptable answer. An unearned "pass" is not.
- Evidence stays under `.artifacts/`, which is ignored. Attach a screenshot to a pull request only when it shows no private data.
