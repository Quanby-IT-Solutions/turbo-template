import { execFileSync, spawnSync } from "node:child_process"
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import ts from "typescript"
import { describe, expect, it } from "vitest"

/** Checked-in artefacts that mislead. */

const root = join(__dirname, "../../../..")
/** The whole file, comments too: for asserting that something appears nowhere. */
const textOf = (p: string) => readFileSync(join(root, p), "utf8")

/** Prose and JSON only. A comment in code could satisfy an assertion about it. */
function read(p: string): string {
	if (!/\.(md|json)$/.test(p) || p.startsWith(".github/")) {
		throw new Error(
			`${p}: use codeOf() to assert what a file does, or textOf() for what it mentions`
		)
	}
	return textOf(p)
}

/** The file without its comments. */
const codeOf = (p: string) => withoutComments(textOf(p), p)

function withoutComments(source: string, path: string): string {
	if (/\.[cm]?[jt]sx?$/.test(path)) return withoutScriptComments(source, path)
	if (path.endsWith(".md")) return source.replace(/<!--[\s\S]*?(-->|$)/g, "")
	return source.split("\n").map(withoutHashComment).join("\n")
}

function withoutScriptComments(source: string, path: string): string {
	const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true)
	const ranges: ts.CommentRange[] = []
	const jsxText: ts.Node[] = []
	const visit = (node: ts.Node) => {
		if (node.kind === ts.SyntaxKind.JsxText) jsxText.push(node)
		ranges.push(...(ts.getLeadingCommentRanges(source, node.pos) ?? []))
		ranges.push(...(ts.getTrailingCommentRanges(source, node.end) ?? []))
		node.getChildren(file).forEach(visit)
	}
	visit(file)
	const characters = source.split("")
	for (const { pos, end } of ranges) {
		// JSX text that starts with `//` is text, not a comment.
		if (jsxText.some(text => pos >= text.pos && pos < text.end)) continue
		characters.fill("", pos, end)
	}
	return characters.join("")
}

/** `#` starts a comment in YAML, shell and env files unless it is quoted or part of a word. */
function withoutHashComment(line: string): string {
	let quote = ""
	for (let i = 0; i < line.length; i++) {
		const character = line.charAt(i)
		const before = line.charAt(i - 1)
		if (quote) {
			if (character === "\\" && quote === '"') i++
			else if (character === quote) quote = ""
		} else if ((character === '"' || character === "'") && /^$|[\s=:([{,]/.test(before)) {
			quote = character
		} else if (character === "#" && /^$|\s/.test(before)) {
			return line.slice(0, i).trimEnd()
		}
	}
	return line
}

describe("codeOf leaves out comments", () => {
	it.each([
		["a.yml", "run: echo # gh api\n# gh api\n", "run: echo\n\n"],
		["a.sh", 'x="a # b" # gone\necho ${#x} don\'t # gone', 'x="a # b"\necho ${#x} don\'t'],
		["a.ts", 'const u = "http://x" // gone\n/* gone */\n', 'const u = "http://x" \n\n'],
		["a.tsx", "const a = <p>// kept {/* gone */}</p>", "const a = <p>// kept {}</p>"],
		["a.md", "kept <!-- gone\n -->end", "kept end"],
	])("%s", (path, source, code) => {
		expect(withoutComments(source, path)).toBe(code)
	})

	it("read() refuses a file where a comment could stand in for the code", () => {
		for (const path of [".husky/pre-push", ".github/workflows/ci.yml", "apps/web/env.ts"]) {
			expect(() => read(path)).toThrow(/codeOf/)
		}
	})
})

function checkMarkdownLocations(directory: string, env = process.env): void {
	const tracked = execFileSync(
		"git",
		[
			"ls-files",
			"-z",
			"--",
			":(icase,glob)**/*.md",
			":(glob)apps/*/package.json",
			":(glob)packages/*/package.json",
			":(glob)tooling/*/package.json",
		],
		{ cwd: directory, encoding: "utf8", env }
	).split("\0")
	const approved = new Set([
		"README.md",
		"TESTING.md",
		".claude/agents/backend-developer.md",
		".claude/agents/code-reviewer.md",
		".claude/agents/devops-infra.md",
		".claude/agents/flutter-expert.md",
		".claude/agents/fullstack-developer.md",
		".claude/agents/web-frontend-developer.md",
		"apps/mobile/ios/Runner/Assets.xcassets/LaunchImage.imageset/README.md",
		...tracked
			.filter(file => file.endsWith("/package.json"))
			.map(file => `${dirname(file)}/README.md`),
	])
	const allowedFolders = ["docs/", ".ruler/", ".github/"]
	const disallowed = tracked.filter(
		file =>
			/\.md$/i.test(file) &&
			!approved.has(file) &&
			!allowedFolders.some(folder => file.startsWith(folder))
	)
	if (disallowed.length > 0) {
		throw new Error(
			[
				"New documentation locations need a human decision. Use root README.md or TESTING.md, docs/, a workspace README.md under apps/, packages/, or tooling/, .ruler/, or .github/.",
				...disallowed.map(file => JSON.stringify(file)),
			].join("\n")
		)
	}
}

describe("tracked Markdown locations", () => {
	it("keeps repository Markdown in approved locations", () => {
		checkMarkdownLocations(root)
	})

	it("reports disallowed paths only after they are added to the index", () => {
		const directory = mkdtempSync(join(tmpdir(), "markdown-locations-"))
		const callerIndex = join(directory, "caller-index")
		const env: NodeJS.ProcessEnv = { ...process.env, GIT_INDEX_FILE: callerIndex }
		const git = (...args: string[]) => execFileSync("git", args, { cwd: directory, env })
		const allowed = [
			"README.md",
			"TESTING.md",
			"docs/guides/setup.md",
			".ruler/skills/example/SKILL.md",
			".github/pull_request_template.md",
			".claude/agents/code-reviewer.md",
			"apps/mobile/ios/Runner/Assets.xcassets/LaunchImage.imageset/README.md",
			"packages/example/package.json",
			"packages/example/README.md",
		]
		const disallowed = [
			".claude/agents/new-agent.md",
			"NOTES.md",
			"apps/missing-workspace/README.md",
			"docs-backup/setup.md",
			"packages/example/src/Draft Plan.MD",
		]
		try {
			const localGitVariables = execFileSync("git", ["rev-parse", "--local-env-vars"], {
				encoding: "utf8",
			})
			for (const variable of localGitVariables.trim().split("\n")) delete env[variable]
			git("init", "--quiet")
			for (const file of [...allowed, ...disallowed]) {
				const path = join(directory, file)
				mkdirSync(dirname(path), { recursive: true })
				writeFileSync(path, file.endsWith(".json") ? "{}\n" : "# Fixture\n")
			}
			git("add", "--force", "--", ...allowed)
			expect(() => checkMarkdownLocations(directory, env)).not.toThrow()

			git("add", "--force", "--", ...disallowed)
			expect(() => checkMarkdownLocations(directory, env)).toThrow(
				[
					"New documentation locations need a human decision. Use root README.md or TESTING.md, docs/, a workspace README.md under apps/, packages/, or tooling/, .ruler/, or .github/.",
					...disallowed.map(file => JSON.stringify(file)),
				].join("\n")
			)
			expect(existsSync(callerIndex)).toBe(false)
		} finally {
			rmSync(directory, { recursive: true, force: true })
		}
	})
})

describe("no working credentials in example files", () => {
	it("packages/db/.env.example ships a placeholder, not a real pair", () => {
		const path = "packages/db/.env.example"
		expect(textOf(path)).not.toContain("postgres://postgres:password@")
		expect(codeOf(path)).toContain("<password>")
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
	const path = "apps/web/app/(site)/(protected)/submit-ticket/page.tsx"
	const page = codeOf(path)

	it("calls the ticket endpoint instead of faking success", () => {
		expect(page).toContain("useSubmitTicketMutation")
		// The trap being removed: a timeout, then an unconditional success message.
		expect(page).not.toContain("setTimeout(resolve, 800)")
		expect(textOf(path)).not.toContain("Replace the placeholder handler")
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
		expect(codeOf("pnpm-workspace.yaml")).toContain("drizzle-orm: 1.0.0-beta")
	})
})

describe("lint is a hard gate", () => {
	// CI runs the root `pnpm lint`, which runs each workspace's `lint` script.
	// A warning that does not fail it is noise, and a `--fix` inside it rewrites
	// the problem away in the runner instead of failing the change that added it.
	// Read the workspace globs (`- apps/*`) so a new workspace folder is not skipped.
	const workspaceDirs = [
		...codeOf("pnpm-workspace.yaml").matchAll(/^\s+-\s+["']?([\w-]+)\/\*["']?\s*$/gm),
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
				"packages/e2e-web/package.json",
				"packages/observability/package.json",
				"tooling/eslint/package.json",
			])
		)
	})

	// A workspace with TypeScript or ESLint-config sources and no `lint` script
	// is code that CI never lints. Config-only folders (prettier, typescript)
	// have no such sources.
	it("every workspace with lintable sources has a lint script", () => {
		const lintable = workspaces.filter(path => {
			const dir = join(root, path, "..")
			const names = [
				...readdirSync(dir),
				...(existsSync(join(dir, "src")) ? readdirSync(join(dir, "src")) : []),
			]
			return names.some(
				name =>
					/\.(ts|tsx|mjs)$/.test(name) && !name.includes(".config.") && !name.endsWith(".d.ts")
			)
		})
		expect(lintable.filter(path => scripts(path).lint === undefined)).toEqual([])
	})

	it("the web e2e suite is typechecked", () => {
		expect(scripts("packages/e2e-web/package.json").typecheck).toMatch(/^tsc\b.*--noEmit/)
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

describe("pre-push runs lint and typecheck first", () => {
	// Lint and typecheck failures should stop a push on the machine that made
	// them, not surface minutes later in CI.
	const hook = codeOf(".husky/pre-push")
	const lines = hook.split("\n").filter(line => line.trim())
	const rootScripts = (JSON.parse(read("package.json")) as { scripts: Record<string, string> })
		.scripts

	it("names the base branch once, as the first command", () => {
		expect(lines[0]).toMatch(/^BASE_BRANCH=["']?\w[\w./-]*["']?$/)
		expect(hook.match(/BASE_BRANCH=/g)).toHaveLength(1)
		// Every remote ref goes through the variable, so renaming dev is one edit.
		const remoteRefs = lines.join("\n").match(/origin\/\S+/g) ?? []
		expect(remoteRefs.length).toBeGreaterThan(0)
		for (const ref of remoteRefs) expect(ref).toMatch(/^origin\/\$BASE_BRANCH\b/)
	})

	it("one command reproduces the hook", () => {
		// Husky 9 runs hooks with `sh -e`, so a failed check stops the script. The
		// manual command must too, or a lint failure would fall through to tests.
		expect(rootScripts["check:push"]).toBe("sh -e .husky/pre-push")
	})

	it("AGENTS.md 'Before you finish' points to the hook and that command", () => {
		const agents = read(".ruler/AGENTS.md")
		const start = agents.indexOf("### Before you finish")
		expect(start).toBeGreaterThan(-1)
		const section = agents.slice(start)
		const end = section.indexOf("\n## ")
		expect(end).toBeGreaterThan(-1)
		const before = section.slice(0, end)
		expect(before).toContain(".husky/pre-push")
		expect(before).toContain("pnpm check:push")
	})

	const CLEAN_GIT_ENV =
		"unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_COMMON_DIR GIT_OBJECT_DIRECTORY GIT_PREFIX;"

	// The hook itself, run the way husky runs it (`sh -e`) in a throwaway repo,
	// with a stub `turbo` that records its arguments and can be told to fail.
	function runHook(options: { withBase: boolean; failOn?: string }) {
		const dir = mkdtempSync(join(tmpdir(), "pre-push-"))
		try {
			// Run inside a shell that drops git's location variables. A hook in a
			// linked worktree exports GIT_DIR, and inheriting it would point these
			// commands at the real repository instead of the throwaway one.
			const git = (...args: string[]) =>
				execFileSync(
					"sh",
					[
						"-c",
						`${CLEAN_GIT_ENV} exec git -c user.name=t -c user.email=t@example.test -c commit.gpgsign=false "$@"`,
						"sh",
						...args,
					],
					{ cwd: dir, encoding: "utf8" }
				).trim()
			git("init", "-q", "-b", "dev")
			writeFileSync(join(dir, "a.txt"), "a\n")
			git("add", ".")
			git("commit", "-q", "-m", "base")
			const base = git("rev-parse", "HEAD")
			if (options.withBase) git("update-ref", "refs/remotes/origin/dev", base)
			git("checkout", "-q", "-b", "feature")
			writeFileSync(join(dir, "b.txt"), "b\n")
			git("add", ".")
			git("commit", "-q", "-m", "change")

			const bin = join(dir, "bin")
			mkdirSync(bin)
			const log = join(dir, "turbo.log")
			writeFileSync(
				join(bin, "turbo"),
				[
					"#!/bin/sh",
					`echo "$* | base=\${TURBO_SCM_BASE:-}" >> "${log}"`,
					'case "$*" in *"$FAIL_ON"*) [ -n "$FAIL_ON" ] && exit 1 ;; esac',
					"exit 0",
				].join("\n")
			)
			chmodSync(join(bin, "turbo"), 0o755)
			// The shell inherits this process's environment and puts the stub first.
			const result = spawnSync(
				"sh",
				[
					"-c",
					`${CLEAN_GIT_ENV} PATH="$1:$PATH" FAIL_ON="$2" TURBO_SCM_BASE= sh -e "$3"`,
					"sh",
					bin,
					options.failOn ?? "",
					join(root, ".husky/pre-push"),
				],
				{ cwd: dir, encoding: "utf8" }
			)
			const calls = existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : []
			return { status: result.status, stderr: result.stderr, calls, base }
		} finally {
			rmSync(dir, { recursive: true, force: true })
		}
	}

	it("lints and typechecks affected workspaces against the merge base, then tests", () => {
		const run = runHook({ withBase: true })
		expect(run.status).toBe(0)
		expect(run.calls).toEqual([
			`run lint typecheck --affected --filter=!@repo/mobile --output-logs=errors-only --ui=stream | base=${run.base}`,
			`run test --filter=!@repo/mobile | base=${run.base}`,
		])
	})

	it("stops the push when lint or typecheck fails, before the tests", () => {
		const run = runHook({ withBase: true, failOn: "lint typecheck" })
		expect(run.status).not.toBe(0)
		expect(run.calls).toHaveLength(1)
		expect(run.calls[0]).toMatch(/^run lint typecheck /)
	})

	it("checks every workspace, and says so, when origin/dev is missing", () => {
		// A single-branch or shallow clone has no origin/dev; an unresolvable
		// TURBO_SCM_BASE would make turbo fail the push instead.
		const run = runHook({ withBase: false })
		expect(run.status).toBe(0)
		expect(run.stderr).toContain("no merge base with origin/dev")
		expect(run.calls[0]).toBe(
			"run lint typecheck --filter=!@repo/mobile --output-logs=errors-only --ui=stream | base="
		)
	})
})

describe("a repeated review correction becomes a guardrail", () => {
	// Each correction a reviewer has made before is filed as a guardrail issue,
	// so it is made only once. The PR template asks; the issue form captures
	// what the check needs; tooling/eslint/README.md holds the checklist.
	const CHECKBOX = "This review corrected a mistake I've corrected before → filed a guardrail issue"

	it("the PR template has the reviewer checkbox and a place to link the issue", () => {
		const template = codeOf(".github/pull_request_template.md")
		expect(template).toContain(`- [ ] ${CHECKBOX}`)
		expect(template).toMatch(/Guardrail issue:\s*#?/i)
	})

	it.each([".github/workflows/auto-draft-pr.yml", ".github/workflows/auto-draft-pr-linear.yml"])(
		"%s keeps the template sections in the PR body it writes",
		path => {
			const workflow = codeOf(path)
			// The real fetch, not just a mention: the template is read from the repo...
			expect(workflow).toMatch(
				/TEMPLATE_PATH="repos\/[^"\n]*contents\/\.github\/pull_request_template\.md"/
			)
			expect(workflow).toMatch(/gh api [^\n]*"\$\{TEMPLATE_PATH\}\?ref=/)
			// ...appended only when the fetch succeeded (a failed gh api prints error JSON)...
			expect(workflow).toMatch(/then\s+cat "\$TEMPLATE_FILE" >> "\$BODY_FILE"/)
			expect(workflow).not.toMatch(/gh api [^\n]*(\\\n[^\n]*)*>> "\$BODY_FILE"/)
			// ...and the PR is created from that body.
			expect(workflow).toMatch(/--body-file "\$BODY_FILE"/)
		}
	)

	it("the guardrail issue form captures pattern, alternative, examples and check type", () => {
		const form = codeOf(".github/ISSUE_TEMPLATE/guardrail.yml")
		expect(form).toMatch(/^labels:\s*\[\s*"?guardrail"?\s*\]/m)
		for (const id of ["bad-pattern", "correct-alternative", "example-files", "check-type"]) {
			expect(form).toMatch(new RegExp(`id:\\s*${id}\\b`))
		}
		for (const kind of ["API change", "Lint rule", "Test", "Type"]) {
			expect(form).toContain(kind)
		}
		// Required, so an issue cannot be filed without what the check needs.
		expect(form.match(/required:\s*true/g)?.length ?? 0).toBeGreaterThanOrEqual(4)
	})

	it("the guardrail form takes a proposal from a project built from the template", () => {
		const form = codeOf(".github/ISSUE_TEMPLATE/guardrail.yml")
		expect(form).toContain("id: source-project")
		expect(form).toMatch(/ships here first/i)
		expect(read("tooling/eslint/README.md")).toContain("/issues/new?template=guardrail.yml")
	})

	it("the publish workflow releases only from dev, after the presets are checked", () => {
		const workflow = codeOf(".github/workflows/publish-presets.yml")
		expect(workflow).toContain("workflow_dispatch")
		expect(workflow).toContain("github.ref == 'refs/heads/dev'")
		// A copy of the template must not publish under this organization's names.
		expect(workflow).toContain("github.repository == 'Quanby-IT-Solutions/turbo-template'")
		expect(workflow).toContain("--ignore-scripts")
		// What was published is installed again, from the registry.
		expect(workflow.indexOf("preset-consumer.mjs --published")).toBeGreaterThan(
			workflow.indexOf("pnpm -r")
		)
		expect(workflow).toMatch(/packages:\s*write/)
		expect(workflow.indexOf("preset-consumer.mjs")).toBeGreaterThan(-1)
		expect(workflow.indexOf("preset-consumer.mjs")).toBeLessThan(workflow.indexOf("pnpm -r"))
	})

	it("tooling/eslint/README.md carries the guardrail checklist and fix precedence", () => {
		const readme = read("tooling/eslint/README.md")
		for (const item of [
			"names the correct alternative",
			"RuleTester",
			"allowlist",
			"pointer",
			"check-public-ids",
			"API change",
		]) {
			expect(readme).toContain(item)
		}
		// Precedence: remove the bad choice with an API change, then a check, prose last.
		const api = readme.indexOf("1. **API change")
		const check = readme.indexOf("2. **Check")
		const prose = readme.indexOf("3. **Prose")
		expect(api).toBeGreaterThan(-1)
		expect(check).toBeGreaterThan(api)
		expect(prose).toBeGreaterThan(check)
	})

	it("a scheduled workflow runs the weekly sample and the monthly count", () => {
		const workflow = codeOf(".github/workflows/guardrail-loop.yml")
		expect(workflow).toContain('cron: "0 1 * * 1"')
		expect(workflow).toContain('cron: "0 2 1 * *"')
		expect(workflow).toContain("workflow_dispatch")
		expect(workflow).toContain("'sample'")
		expect(workflow).toContain("'report'")
		expect(workflow).toMatch(/node tooling\/eslint\/guardrail-loop\.mjs "\$COMMAND"/)
		expect(workflow).toContain("GITHUB_STEP_SUMMARY")
	})

	it("README documents the weekly read-through and the monthly count", () => {
		const readme = read("tooling/eslint/README.md")
		expect(readme).toContain("pnpm guardrails:sample")
		expect(readme).toContain("pnpm guardrails:report")
		const rootScripts = (JSON.parse(read("package.json")) as { scripts: Record<string, string> })
			.scripts
		expect(rootScripts["guardrails:sample"]).toMatch(/guardrail-loop\.mjs sample/)
		expect(rootScripts["guardrails:report"]).toMatch(/guardrail-loop\.mjs report/)
	})
})

describe("a monthly metrics report runs on data, not memory", () => {
	const workflow = codeOf(".github/workflows/metrics-report.yml")

	it("runs monthly and on demand", () => {
		expect(workflow).toMatch(/schedule:\s*\n\s*- cron: "[^"]+ 1 \* \*"/)
		expect(workflow).toContain("workflow_dispatch")
	})

	it("reads only what it needs", () => {
		const block = workflow.slice(workflow.indexOf("permissions:"), workflow.indexOf("jobs:"))
		const scopes = [...block.matchAll(/^\s+([a-z-]+):\s*(\w+)/gm)].map(
			([, scope, level]) => `${scope}:${level}`
		)
		expect(scopes.sort()).toEqual(["actions:read", "contents:read", "pull-requests:read"])
	})

	it("has the full history and publishes the report as the job summary", () => {
		expect(workflow).toMatch(/fetch-depth:\s*0/)
		// Into the job summary, and into the run log too (summaries have no API).
		// pipefail, on the line before: a failing script must still fail the step.
		expect(workflow).toMatch(
			/^[ \t]*set -o pipefail\n[ \t]*node scripts\/metrics-report\.mjs[^\n]*\| tee -a "\$GITHUB_STEP_SUMMARY"/m
		)
	})

	it("the PR template says how an agent PR is marked", () => {
		// The guidance to authors is itself a comment in the template.
		const template = textOf(".github/pull_request_template.md")
		expect(template).toContain("noreply@anthropic.com")
		expect(template).toContain("`agent` label")
	})

	it("CI runs the script tests", () => {
		expect(codeOf(".github/workflows/ci.yml")).toMatch(/node --test "scripts\/\*\.test\.mjs"/)
	})
})
