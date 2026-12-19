#!/usr/bin/env node
/**
 * Monthly throughput and quality report, for decisions like automerge.
 *
 *   node scripts/metrics-report.mjs [--months 6]
 *
 * Prints Markdown for the last N complete calendar months (default 6, so every
 * run carries the 6-month baseline). The "Metrics report" workflow writes it to
 * its job summary. Needs `git` with full history and the GitHub CLI (`gh`)
 * signed in. A metric whose data cannot be read shows "not measured"; the
 * report never fails because of one metric.
 */
import { execFileSync } from "node:child_process"
import { realpathSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { isAgentPr } from "../tooling/eslint/guardrail-loop.mjs"

const DAY = 24 * 60 * 60 * 1000

/**
 * @typedef {{ label: string, from: Date, to: Date }} Month
 * @typedef {{ number: number, author: string, isAgent: boolean }} PrSummaryInput
 * @typedef {{ customRules: number, restrictionEntries: number, structuralTests: number, total: number }} Guardrails
 * @typedef {{ workspace: string, comment: number, total: number, share: number }} CommentRow
 * @typedef {{ runs: number, minutes: number, minutesPerPr: number | null, failuresByCheck: Array<[string, number]> }} CiSummary
 * @typedef {{ merged: number, agent: number, agentShare: number, contributors: string[], bots: string[] }} PrSummary
 * @typedef {{ label: string, prs: PrSummary | null, reverts: number | null, guardrails: Guardrails | null, escapes: number | null, comments: CommentRow[] | null, ci: CiSummary | null }} MonthReport
 */

/**
 * The last `count` complete calendar months before `now`, oldest first (UTC).
 *
 * @param {Date} now
 * @param {number} count
 * @returns {Month[]}
 */
export function monthWindows(now, count) {
	const months = []
	for (let back = count; back >= 1; back--) {
		const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1))
		const to = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1))
		const label = `${from.getUTCFullYear()}-${String(from.getUTCMonth() + 1).padStart(2, "0")}`
		months.push({ label, from, to })
	}
	return months
}

/** Bots and GitHub Apps open PRs too; they are not people. */
const isBot = (/** @type {string} */ login) => login.startsWith("app/") || login.endsWith("[bot]")

/**
 * @param {PrSummaryInput[]} prs
 * @returns {PrSummary}
 */
export function summarizePrs(prs) {
	const authors = [...new Set(prs.map(pr => pr.author))].sort()
	const agent = prs.filter(pr => pr.isAgent).length
	return {
		merged: prs.length,
		agent,
		agentShare: prs.length === 0 ? 0 : round((agent / prs.length) * 100),
		contributors: authors.filter(login => !isBot(login)),
		bots: authors.filter(isBot),
	}
}

/**
 * Reverts only, the way `git revert` titles them. Follow-up fixes are not
 * counted, by definition.
 *
 * @param {string[]} subjects
 */
export function revertCount(subjects) {
	return subjects.filter(subject => subject.startsWith('Revert "')).length
}

/** Structural (architecture) tests: each case is one guardrail. Add new files here. */
export const STRUCTURAL_TEST_FILES = [
	"apps/web/features/tickets/repo-hygiene.test.ts",
	"apps/backend/test/access-markers.e2e-spec.ts",
]

const isEslintConfig = (/** @type {string} */ path) =>
	(/^tooling\/eslint\/[^/]+\.mjs$/.test(path) && !path.endsWith(".test.mjs")) ||
	/^(apps|packages|tooling)\/[^/]+\/eslint\.config\.mjs$/.test(path)

/**
 * Guardrails = custom lint rules (a `create(context)` in tooling/eslint) +
 * restriction entries (each `message:` in an ESLint config, one per banned
 * import, property or syntax) + structural test cases. A count, not a judgement.
 *
 * @param {Record<string, string>} files path -> contents
 * @returns {Guardrails}
 */
export function countGuardrails(files) {
	let customRules = 0
	let restrictionEntries = 0
	let structuralTests = 0
	for (const [path, content] of Object.entries(files)) {
		if (isEslintConfig(path)) {
			customRules += matches(content, /\bcreate\s*\(\s*context\s*\)/g)
			restrictionEntries += matches(content, /\bmessage:\s*\S/g)
		}
		if (STRUCTURAL_TEST_FILES.includes(path)) {
			structuralTests += matches(content, /^\s*(?:void\s+)?it(?:\.each\([^)]*\))?\(/gm)
		}
	}
	return {
		customRules,
		restrictionEntries,
		structuralTests,
		total: customRules + restrictionEntries + structuralTests,
	}
}

/**
 * `eslint-disable` directives (a raw count of comment directives in tracked
 * source; directive-shaped text in test fixtures is counted too).
 *
 * @param {string[]} lines
 */
export function countEscapes(lines) {
	return lines.filter(line => /(?:\/\/|\/\*)\s*eslint-disable/.test(line)).length
}

/**
 * @param {Record<string, { comment: number, total: number }>} byWorkspace
 * @returns {CommentRow[]}
 */
export function commentDensity(byWorkspace) {
	return Object.entries(byWorkspace)
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([workspace, { comment, total }]) => ({
			workspace,
			comment,
			total,
			share: total === 0 ? 0 : round((comment / total) * 100),
		}))
}

/**
 * @param {Array<{ id: number, minutes: number, conclusion: string | null }>} runs
 * @param {string[]} failedJobs "workflow / job" for each failed job
 * @param {number} mergedPrs
 * @returns {CiSummary}
 */
export function summarizeCi(runs, failedJobs, mergedPrs) {
	const minutes = round(runs.reduce((sum, run) => sum + run.minutes, 0))
	/** @type {Map<string, number>} */
	const failures = new Map()
	for (const job of failedJobs) failures.set(job, (failures.get(job) ?? 0) + 1)
	return {
		runs: runs.length,
		minutes,
		minutesPerPr: mergedPrs === 0 ? null : round(minutes / mergedPrs),
		failuresByCheck: [...failures.entries()].sort(
			(a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
		),
	}
}

const NOT_MEASURED = "not measured"

/**
 * @param {MonthReport[]} months
 * @param {Date} generatedAt
 */
export function renderReport(months, generatedAt) {
	const cell = (/** @type {unknown} */ value) =>
		value === null || value === undefined ? NOT_MEASURED : String(value)
	const pct = (/** @type {number} */ value) => `${value}%`
	const header = `| Metric | ${months.map(m => m.label).join(" | ")} |`
	const rule = `|---|${months.map(() => "---:").join("|")}|`
	/** @param {string} name @param {(m: MonthReport) => unknown} pick */
	const row = (name, pick) => `| ${name} | ${months.map(m => cell(pick(m))).join(" | ")} |`

	const lines = [
		"# Metrics report",
		"",
		`Generated ${generatedAt.toISOString().slice(0, 10)}. Calendar months, UTC. Definitions are below the tables.`,
		"",
		header,
		rule,
		row("Merged PRs to `dev`", m => m.prs?.merged),
		row("Contributors (people with a merged PR)", m => m.prs?.contributors.length),
		row("Agent PRs", m => m.prs?.agent),
		row("Agent share", m => (m.prs ? pct(m.prs.agentShare) : null)),
		row("Reverts", m => m.reverts),
		row("Revert rate", m =>
			m.prs && m.reverts !== null && m.prs.merged > 0
				? pct(round((m.reverts / m.prs.merged) * 100))
				: m.reverts === null
					? null
					: "0%"
		),
		row("Guardrails (rules + restrictions + structural tests)", m => m.guardrails?.total),
		row("`eslint-disable` directives", m => m.escapes),
		row("CI runs", m => m.ci?.runs),
		row("CI minutes (wall clock)", m => m.ci?.minutes),
		row("CI minutes per merged PR", m =>
			m.ci && m.ci.minutesPerPr === null ? "n/a" : m.ci?.minutesPerPr
		),
		row("Performance improvements / regressions", () => "not yet measured"),
		"",
	]

	const latest = months.at(-1)
	if (latest) {
		lines.push(`## ${latest.label} in detail`, "")
		lines.push(
			`**Contributors:** ${latest.prs ? latest.prs.contributors.join(", ") || "none" : NOT_MEASURED}` +
				(latest.prs?.bots.length
					? ` (bots and apps, not counted: ${latest.prs.bots.join(", ")})`
					: ""),
			""
		)
		if (latest.guardrails) {
			const g = latest.guardrails
			lines.push(
				`**Guardrails:** ${g.total} = ${g.customRules} custom lint rules + ${g.restrictionEntries} restriction entries + ${g.structuralTests} structural tests.`,
				""
			)
		}
		lines.push("**Comment lines per workspace** (at the end of the month):", "")
		if (latest.comments) {
			lines.push("| Workspace | Comment lines | Total lines | Share |", "|---|---:|---:|---:|")
			for (const r of latest.comments) {
				lines.push(`| ${r.workspace} | ${r.comment} | ${r.total} | ${pct(r.share)} |`)
			}
		} else {
			lines.push(NOT_MEASURED)
		}
		lines.push("", "**CI failures by check:**", "")
		if (!latest.ci) lines.push(NOT_MEASURED)
		else if (latest.ci.failuresByCheck.length === 0) lines.push("none")
		else {
			lines.push("| Check | Failures |", "|---|---:|")
			for (const [check, count] of latest.ci.failuresByCheck) lines.push(`| ${check} | ${count} |`)
		}
		lines.push("")
	}

	lines.push(
		"## Definitions",
		"",
		"- **Merged PRs:** PRs merged into `dev` in the month.",
		"- **Contributors:** people who authored at least one merged PR. Bots and GitHub Apps are listed separately.",
		"- **Agent PR:** a Claude co-author trailer (`Co-Authored-By: Claude … <noreply@anthropic.com>`) in the PR or its commits, a Claude Code footer, or the `agent` label.",
		'- **Revert rate:** only `Revert "…"` commits on `dev`\'s first-parent history, divided by merged PRs. Follow-up fixes are not included.',
		"- **Guardrails:** custom lint rules in `tooling/eslint` + restriction entries (each `message:` in an ESLint config) + structural test cases.",
		"- **`eslint-disable` directives:** a raw count of comment directives in tracked source, at the end of the month.",
		"- **Comment lines:** lines starting with `//`, `/*` or `*` in TypeScript, JavaScript and Dart files.",
		"- **CI failures by check:** failed jobs (workflow / job) in runs created in the month. Pre-push runs locally and is not measured.",
		"- **CI minutes:** wall-clock duration of workflow runs created in the month (parallel jobs bill more). A proxy for verification cost.",
		"- **Performance:** not yet measured; it needs the performance budget to land."
	)
	return `${lines.join("\n")}\n`
}

/** @param {string} text @param {RegExp} pattern */
function matches(text, pattern) {
	return (text.match(pattern) ?? []).length
}

/** @param {number} value */
function round(value) {
	return Math.round(value * 10) / 10
}

// ---------------------------------------------------------------------------
// Gathering (git + gh). Each metric is fetched on its own and falls back to
// null ("not measured") if its source fails.

/** @param {string} command @param {string[]} args */
function run(command, args) {
	return execFileSync(command, args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 })
}

/**
 * @template T
 * @param {string} name
 * @param {() => T} measure
 * @returns {T | null}
 */
function attempt(name, measure) {
	try {
		return measure()
	} catch (error) {
		process.stderr.write(
			`metrics: ${name} not measured: ${error instanceof Error ? error.message.split("\n")[0] : String(error)}\n`
		)
		return null
	}
}

/** @param {unknown} text */
const parseJson = text => /** @type {unknown} */ (JSON.parse(String(text)))

/** The last commit on dev's first-parent line before `date`, or null. */
function revisionAt(/** @type {Date} */ date, /** @type {string} */ ref) {
	const sha = run("git", [
		"rev-list",
		"-1",
		"--first-parent",
		`--before=${date.toISOString()}`,
		ref,
	]).trim()
	return sha || null
}

/** @param {string} rev @param {string[]} paths */
function filesAt(rev, paths) {
	/** @type {Record<string, string>} */
	const files = {}
	const listed = run("git", ["ls-tree", "-r", "--name-only", rev]).split("\n")
	for (const path of listed) {
		if (
			paths.some(wanted => wanted === path) ||
			/^tooling\/eslint\/[^/]+\.mjs$/.test(path) ||
			/\/eslint\.config\.mjs$/.test(path)
		) {
			files[path] = run("git", ["show", `${rev}:${path}`])
		}
	}
	return files
}

const SOURCE = ["*.ts", "*.tsx", "*.js", "*.mjs", "*.cjs", "*.dart"].map(ext => `:(glob)**/${ext}`)

/**
 * `git grep` with exit code 1 (no match) treated as no lines, not an error.
 *
 * @param {string[]} args
 */
function gitGrep(args) {
	try {
		return run("git", ["grep", ...args])
			.split("\n")
			.filter(Boolean)
	} catch (error) {
		if (error && typeof error === "object" && "status" in error && error.status === 1) return []
		throw error
	}
}

/** @param {string} rev @param {string} pattern @param {string[]} pathspecs */
function grepCounts(rev, pattern, pathspecs) {
	return gitGrep(["-c", "-E", pattern, rev, "--", ...pathspecs]).map(line =>
		Number(line.split(":").at(-1))
	)
}

/** @param {string} rev */
function escapesAt(rev) {
	return countEscapes(
		gitGrep(["-h", "-E", "(//|/\\*)[[:space:]]*eslint-disable", rev, "--", ...SOURCE])
	)
}

/** @param {string} rev */
function commentsAt(rev) {
	const workspaces = run("git", ["ls-tree", "-r", "--name-only", rev])
		.split("\n")
		.filter(path => /^(apps|packages|tooling)\/[^/]+\/package\.json$/.test(path))
		.map(path => path.replace(/\/package\.json$/, ""))
	/** @type {Record<string, { comment: number, total: number }>} */
	const byWorkspace = {}
	for (const workspace of workspaces) {
		const specs = SOURCE.map(spec => spec.replace("**/", `${workspace}/**/`))
		const sum = (/** @type {number[]} */ counts) => counts.reduce((a, b) => a + b, 0)
		byWorkspace[workspace] = {
			comment: sum(grepCounts(rev, "^[[:space:]]*(//|/\\*|\\*)", specs)),
			total: sum(grepCounts(rev, "", specs)),
		}
	}
	return commentDensity(byWorkspace)
}

/** @param {string} repo @param {Month} month */
function prsIn(repo, month) {
	const query = `repo:${repo} is:pr is:merged base:dev merged:${day(month.from)}..${day(new Date(month.to.getTime() - DAY))}`
	const pages = run("gh", [
		"api",
		"graphql",
		"--paginate",
		"-f",
		`q=${query}`,
		"-f",
		"query=query($q: String!, $endCursor: String) { search(query: $q, type: ISSUE, first: 25, after: $endCursor) { pageInfo { hasNextPage endCursor } nodes { ... on PullRequest { number body author { __typename login } labels(first: 20) { nodes { name } } commits(first: 100) { nodes { commit { message } } } } } } }",
		"--jq",
		// GitHub Apps come back as Bot with a bare login; mark them like the REST API does.
		'.data.search.nodes[] | {number, body, author: (if .author.__typename == "Bot" then "app/" + .author.login else (.author.login // "ghost") end), labels: [.labels.nodes[] | {name}], messages: [.commits.nodes[].commit.message]}',
	])
	return pages
		.split("\n")
		.filter(Boolean)
		.map(line => {
			const pr =
				/** @type {{ number: number, body: string, author: string, labels: Array<{ name: string }>, messages: string[] }} */ (
					parseJson(line)
				)
			return {
				number: pr.number,
				author: pr.author,
				isAgent: isAgentPr(
					{ number: pr.number, title: "", url: "", body: pr.body, labels: pr.labels },
					pr.messages
				),
			}
		})
}

/** @param {string} ref @param {Month} month */
function revertsIn(ref, month) {
	const subjects = run("git", [
		"log",
		"--first-parent",
		`--since=${month.from.toISOString()}`,
		`--until=${month.to.toISOString()}`,
		"--format=%s",
		ref,
	])
	return revertCount(subjects.split("\n"))
}

/** @param {string} repo @param {Month} month @param {number} mergedPrs */
function ciIn(repo, month, mergedPrs) {
	const created = `${month.from.toISOString().slice(0, 19)}Z..${new Date(month.to.getTime() - 1000).toISOString().slice(0, 19)}Z`
	const runs = run("gh", [
		"api",
		"--paginate",
		`repos/${repo}/actions/runs?per_page=100&created=${created}`,
		"--jq",
		'.workflow_runs[] | select(.status == "completed") | {id, name, conclusion}',
	])
		.split("\n")
		.filter(Boolean)
		.map(line => {
			const r = /** @type {{ id: number, name: string, conclusion: string | null }} */ (
				parseJson(line)
			)
			// updated_at moves long after a run ends (log clean-up), so ask for the
			// run's own wall-clock duration.
			const ms = Number(
				run("gh", [
					"api",
					`repos/${repo}/actions/runs/${r.id}/timing`,
					"--jq",
					".run_duration_ms // 0",
				]).trim()
			)
			return { id: r.id, name: r.name, conclusion: r.conclusion, minutes: ms / 60000 }
		})
	/** @type {string[]} */
	const failedJobs = []
	for (const failed of runs.filter(r => r.conclusion === "failure")) {
		const jobs = run("gh", [
			"api",
			"--paginate",
			`repos/${repo}/actions/runs/${failed.id}/jobs?per_page=100`,
			"--jq",
			'.jobs[] | select(.conclusion == "failure") | .name',
		])
		for (const job of jobs.split("\n").filter(Boolean)) failedJobs.push(`${failed.name} / ${job}`)
	}
	return summarizeCi(runs, failedJobs, mergedPrs)
}

/** @param {Date} date */
const day = date => date.toISOString().slice(0, 10)

/** @param {string[]} args */
function parseMonths(args) {
	if (args.length === 0) return 6
	if (
		args.length === 2 &&
		args[0] === "--months" &&
		/^\d+$/.test(args[1] ?? "") &&
		Number(args[1]) >= 1 &&
		Number(args[1]) <= 24
	) {
		return Number(args[1])
	}
	throw new Error("Usage: metrics-report.mjs [--months N] (1-24)")
}

function main() {
	const count = parseMonths(process.argv.slice(2))
	const repo =
		process.env.GH_REPO ??
		run("gh", ["repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner"]).trim()
	const ref =
		attempt("dev history", () => {
			run("git", ["rev-parse", "--verify", "origin/dev"])
			return "origin/dev"
		}) ?? "HEAD"
	/** @type {MonthReport[]} */
	const reports = []
	for (const month of monthWindows(new Date(), count)) {
		const prList = attempt(`${month.label} PRs`, () => prsIn(repo, month))
		const prs = prList ? summarizePrs(prList) : null
		const rev = attempt(`${month.label} revision`, () => revisionAt(month.to, ref))
		reports.push({
			label: month.label,
			prs,
			reverts: attempt(`${month.label} reverts`, () => revertsIn(ref, month)),
			guardrails: rev
				? attempt(`${month.label} guardrails`, () =>
						countGuardrails(filesAt(rev, STRUCTURAL_TEST_FILES))
					)
				: null,
			escapes: rev ? attempt(`${month.label} eslint-disable`, () => escapesAt(rev)) : null,
			comments: rev ? attempt(`${month.label} comments`, () => commentsAt(rev)) : null,
			ci: prs ? attempt(`${month.label} CI`, () => ciIn(repo, month, prs.merged)) : null,
		})
	}
	process.stdout.write(renderReport(reports, new Date()))
}

const invokedPath = process.argv[1]
if (invokedPath && realpathSync(invokedPath) === realpathSync(fileURLToPath(import.meta.url))) {
	try {
		main()
	} catch (error) {
		process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
		process.exitCode = 1
	}
}
