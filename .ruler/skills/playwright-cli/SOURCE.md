# Source

Copied from [microsoft/playwright-cli](https://github.com/microsoft/playwright-cli) at tag `v0.1.27`, commit `d699ce8a1bab86b75e25caf3c465b821b1ca24a1`, path `skills/playwright-cli`. `LICENSE` comes from the repository root. Apache-2.0 licensed.

One change: the `allowed-tools` line was removed from `SKILL.md`. It would have approved every `playwright-cli` and `npx playwright` command without asking, including ones that run arbitrary code or attach to a personal browser.

The runtime is `@playwright/cli` 0.1.27 in `packages/e2e-web`. Keep both on the same version. To update, follow `docs/agent-skill-sources.md`.
