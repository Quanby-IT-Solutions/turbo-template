import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

/** Checked-in artefacts that mislead. */

const root = join(__dirname, "../../../..")
const read = (p: string) => readFileSync(join(root, p), "utf8")

describe("no working credentials in example files", () => {
	it("packages/db/.env.example ships a placeholder, not a real pair", () => {
		const env = read("packages/db/.env.example")
		expect(env).not.toContain("postgres://postgres:password@")
		expect(env).toContain("<password>")
	})

	it("README uses angle brackets, not scanner-tripping key prefixes", () => {
		const readme = read("README.md")
		// `AKIA` and `GOCSPX-` are the literal prefixes secret scanners match on;
		// shipping them as examples produces alerts with nothing behind them.
		expect(readme).not.toContain("`AKIA...`")
		expect(readme).not.toContain("`GOCSPX-...`")
	})
})

describe("dead weight is gone", () => {
	it("has no unused root Dockerfile", () => {
		// It built the whole monorepo with dev dependencies and full source into a
		// shipped image, and nothing referenced it. The real ones are per-app.
		expect(existsSync(join(root, "Dockerfile"))).toBe(false)
		expect(existsSync(join(root, "apps/backend/Dockerfile"))).toBe(true)
		expect(existsSync(join(root, "apps/web/Dockerfile"))).toBe(true)
	})
})

describe("submit form is real", () => {
	const page = read("apps/web/app/(site)/(protected)/submit-ticket/page.tsx")

	it("calls the ticket endpoint instead of faking success", () => {
		expect(page).toContain("useSubmitTicketMutation")
		// The trap being removed: a timeout, then an unconditional success message.
		expect(page).not.toContain("setTimeout(resolve, 800)")
		expect(page).not.toContain("Replace the placeholder handler")
	})

	it("reports failure to assistive tech as an alert, not a status", () => {
		expect(page).toContain('role="alert"')
	})

	it("does not read the form off a released synthetic event", () => {
		expect(page).not.toContain("event.currentTarget.reset()")
	})
})

describe("drizzle 1.0 upgrade is tracked", () => {
	it("records the deferred upgrade and keeps the pins exact", () => {
		expect(read("docs/UPGRADES.md")).toContain("drizzle-orm / drizzle-kit 1.0")
		// A range on a pre-release is the specific risk the entry warns about.
		expect(read("packages/db/package.json")).toContain('"drizzle-kit": "1.0.0-beta')
		expect(read("pnpm-workspace.yaml")).toContain("drizzle-orm: 1.0.0-beta")
	})
})

describe("lint is a hard gate", () => {
	// CI runs the root `pnpm lint`, which runs each workspace's `lint` script.
	// A warning that does not fail it is noise, and a `--fix` inside it rewrites
	// the problem away in the runner instead of failing the change that added it.
	// Read the workspace globs (`- apps/*`) so a new workspace folder is not skipped.
	const workspaceDirs = [
		...read("pnpm-workspace.yaml").matchAll(/^\s+-\s+["']?([\w-]+)\/\*["']?\s*$/gm),
	].map(match => match[1] ?? "")
	const workspaces = workspaceDirs.flatMap(dir =>
		readdirSync(join(root, dir), { withFileTypes: true })
			.filter(entry => entry.isDirectory())
			.map(entry => `${dir}/${entry.name}/package.json`)
			.filter(path => existsSync(join(root, path)))
	)
	const scripts = (path: string) =>
		(JSON.parse(read(path)) as { scripts?: Record<string, string> }).scripts ?? {}
	const linted = workspaces.filter(path => scripts(path).lint !== undefined)

	it("reads the workspace folders from pnpm-workspace.yaml", () => {
		expect(workspaceDirs).toEqual(expect.arrayContaining(["apps", "packages", "tooling"]))
	})

	it("finds every TypeScript workspace that lints", () => {
		expect(linted).toEqual(
			expect.arrayContaining([
				"apps/backend/package.json",
				"apps/web/package.json",
				"packages/auth/package.json",
				"packages/contracts/package.json",
				"packages/db/package.json",
				"packages/observability/package.json",
			])
		)
	})

	it.each(linted)("%s: lint fails on any warning and never fixes", path => {
		const { lint } = scripts(path)
		// Exactly one limit, and it is 0: ESLint keeps the last `--max-warnings`.
		expect(lint?.match(/--max-warnings/g)).toHaveLength(1)
		expect(lint).toMatch(/--max-warnings[ =]0(\s|$)/)
		expect(lint).not.toMatch(/--fix\b/)
		// Nothing may swallow the exit code (`|| true`, `; exit 0`, `&& ...`).
		expect(lint).not.toMatch(/\|\||;|&&|exit 0/)
	})

	it.each(linted)("%s: lint:fix is the only script that fixes", path => {
		const fix = scripts(path)["lint:fix"]
		expect(fix).toMatch(/--fix\b/)
		expect(fix).not.toMatch(/--max-warnings/)
	})

	it("root lint does not fix and root lint:fix runs the workspace lint:fix", () => {
		const rootScripts = scripts("package.json")
		expect(rootScripts.lint).toMatch(/^turbo run lint /)
		expect(rootScripts.lint).not.toMatch(/--fix\b/)
		// A root limit is appended to every workspace call and would override their 0.
		expect(rootScripts.lint).not.toMatch(/--max-warnings/)
		expect(rootScripts.lint).not.toMatch(/\|\||;|&&|exit 0/)
		expect(rootScripts["lint:fix"]).toMatch(/^turbo run lint:fix /)
	})

	it("turbo never caches lint:fix, which rewrites sources", () => {
		const turbo = JSON.parse(read("turbo.json")) as { tasks: Record<string, { cache?: boolean }> }
		expect(turbo.tasks["lint:fix"]?.cache).toBe(false)
	})
})
