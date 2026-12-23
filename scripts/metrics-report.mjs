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
import { mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { isAgentPr } from "../tooling/eslint/guardrail-loop.mjs"

/**
 * @typedef {{ label: string, from: Date, to: Date }} Month
 * @typedef {{ number: number, author: string, isAgent: boolean }} PrSummaryInput
 * @typedef {{ customRules: number, restrictionEntries: number, structuralTests: number, total: number }} Guardrails
 * @typedef {{ workspace: string, comment: number, total: number, share: number }} CommentRow
 * @typedef {{ runs: number, minutes: number, minutesPerPr: number | null, failuresByCheck: Array<[string, number]>, incomplete: string | null }} CiSummary
 * @typedef {{ merged: number, agent: number, agentShare: number | null, contributors: string[], bots: string[] }} PrSummary
 * @typedef {{ created_at: string, expired: boolean, workflow_run: { id: number, head_branch: string, repository_id: number, head_repository_id: number } }} PerformanceArtifact
 * @typedef {{ improvements: string[], regressions: string[] }} PerformanceDiff
 * @typedef {PerformanceDiff & { at: Date }} SinceLastReport
 * @typedef {{ thresholds?: { warn: number, floors: Record<string, number>, reportFloors?: Record<string, number> }, calibrationMs?: number, bundle?: Record<string, number>, vitals?: Record<string, Record<string, number>>, latency?: Record<string, Record<string, number>> }} PerformanceResults
 * @typedef {{ label: string, performance?: PerformanceDiff | null, prs: PrSummary | null, reverts: number | null, guardrails: Guardrails | null, escapes: number | null, comments: CommentRow[] | null, ci: CiSummary | null }} MonthReport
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

/** Bots, GitHub Apps and deleted accounts ("ghost") are not counted as people. */
const isBot = (/** @type {string} */ login) =>
	login.startsWith("app/") || login.endsWith("[bot]") || login === "ghost"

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
		agentShare: prs.length === 0 ? null : round((agent / prs.length) * 100),
		contributors: authors.filter(login => !isBot(login)),
		bots: authors.filter(isBot),
	}
}

/**
 * Reverts only, the way `git revert` and GitHub's Revert button title them.
 * A revert that arrived through a PR is counted by its PR title (it may land
 * as a merge commit whose subject is "Merge pull request …"); a revert pushed
 * straight to dev is counted by its commit subject. Squash commits end with
 * "(#N)" and are already counted by their PR. Follow-up fixes are not counted.
 *
 * @param {string[]} subjects first-parent commit subjects on dev in the month
 * @param {string[]} prTitles titles of PRs merged in the month
 */
export function revertCount(subjects, prTitles) {
	const isRevert = (/** @type {string} */ text) => text.startsWith('Revert "')
	const prReverts = prTitles.filter(isRevert)
	// A rebase-merged revert PR lands with its own subject (no "(#N)"), equal to
	// its title: it is already counted through the PR.
	const direct = subjects.filter(
		subject => isRevert(subject) && !/\(#\d+\)$/.test(subject) && !prReverts.includes(subject)
	).length
	const viaPr = prReverts.length
	return viaPr + direct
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
 * @param {Array<{ id: number, minutes: number, conclusion: string | null }>} runs timed runs
 * @param {string[]} failedJobs "workflow / job" for each failed job attempt
 * @param {number | null} mergedPrs null when the PR count is unknown
 * @param {{ skipped?: number, truncatedAt?: number, jobLookupsFailed?: number }} [gaps]
 * @returns {CiSummary}
 */
export function summarizeCi(runs, failedJobs, mergedPrs, gaps = {}) {
	const minutes = round(runs.reduce((sum, run) => sum + run.minutes, 0))
	/** @type {Map<string, number>} */
	const failures = new Map()
	for (const job of failedJobs) failures.set(job, (failures.get(job) ?? 0) + 1)
	const notes = []
	if (gaps.truncatedAt) {
		notes.push(`over ${gaps.truncatedAt} runs; only the first ${gaps.truncatedAt} read`)
	}
	if (gaps.jobLookupsFailed) {
		const n = gaps.jobLookupsFailed
		notes.push(`jobs of ${n} failed run${n === 1 ? "" : "s"} not read`)
	}
	if (gaps.skipped) notes.push(`${gaps.skipped} run${gaps.skipped === 1 ? "" : "s"} not timed`)
	return {
		runs: runs.length,
		minutes,
		minutesPerPr: !mergedPrs ? null : round(minutes / mergedPrs),
		failuresByCheck: [...failures.entries()].sort(
			(a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
		),
		incomplete: notes.length ? notes.join("; ") : null,
	}
}

/** Route sizes are exact, so they need far less slack than timings. */
const BUNDLE_NOISE = 0.02

/**
 * What got better and what got worse between two performance runs. Lower is
 * better for every measurement. Timings within the run's own warning threshold
 * and floor are noise.
 *
 * @param {PerformanceResults} previous
 * @param {PerformanceResults} current
 * @returns {PerformanceDiff}
 */
export function diffPerformance(previous, current) {
	/** @type {PerformanceDiff} */
	const diff = { improvements: [], regressions: [] }
	const warn = current.thresholds?.warn ?? 0.1
	/** @param {string} name @param {number} then @param {number | undefined} now @param {number} share @param {number} floor */
	const judge = (name, then, now, share, floor) => {
		if (now === undefined) return
		const change = now - then
		if (Math.abs(change) <= floor || Math.abs(change) < then * share) return
		const percent = then ? ` (${change > 0 ? "+" : ""}${Math.round((change / then) * 100)}%)` : ""
		diff[change > 0 ? "regressions" : "improvements"].push(`${name}: ${then} -> ${now}${percent}`)
	}
	for (const [route, then] of Object.entries(previous.bundle ?? {})) {
		judge(`client JS ${route}`, then, current.bundle?.[route], BUNDLE_NOISE, 0)
	}
	// Slower or faster machines, not slower or faster code.
	const speed =
		previous.calibrationMs && current.calibrationMs
			? Math.min(2, Math.max(0.5, current.calibrationMs / previous.calibrationMs))
			: 1
	const floors = current.thresholds?.reportFloors ?? current.thresholds?.floors
	for (const kind of /** @type {const} */ (["vitals", "latency"])) {
		for (const [name, metrics] of Object.entries(previous[kind] ?? {})) {
			for (const [metric, then] of Object.entries(metrics)) {
				const now = current[kind]?.[name]?.[metric]
				const scaled = ["tbt", "p50", "p95"].includes(metric) ? speed : 1
				const comparable = now === undefined ? now : Math.round((now / scaled) * 10) / 10
				judge(`${name} ${metric}`, then, comparable, warn, floors?.[metric] ?? 0)
			}
		}
	}
	return diff
}

const NOT_MEASURED = "not measured"

/**
 * @param {MonthReport[]} months
 * @param {Date} generatedAt
 * @param {SinceLastReport | null} [sinceLast]
 */
export function renderReport(months, generatedAt, sinceLast = null) {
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
		row("Agent share", m =>
			!m.prs ? null : m.prs.agentShare === null ? "n/a" : pct(m.prs.agentShare)
		),
		row("Reverts", m => m.reverts),
		row("Revert rate", m => {
			// Never a made-up 0%: unknown inputs are "not measured", no PRs is n/a.
			if (!m.prs || m.reverts === null) return null
			if (m.prs.merged === 0) return "n/a"
			return pct(round((m.reverts / m.prs.merged) * 100))
		}),
		row("Guardrails (rules + restrictions + structural tests)", m => m.guardrails?.total),
		row("`eslint-disable` directives", m => m.escapes),
		row("CI runs (CI workflow)", m => m.ci?.runs),
		row("CI minutes (wall clock)", m =>
			m.ci ? (m.ci.incomplete ? `${m.ci.minutes} (${m.ci.incomplete})` : m.ci.minutes) : null
		),
		row("CI minutes per merged PR", m => {
			if (!m.ci) return null
			if (m.ci.minutesPerPr === null) return "n/a"
			return m.ci.incomplete ? `${m.ci.minutesPerPr} (incomplete)` : m.ci.minutesPerPr
		}),
		row("Performance improvements / regressions", m =>
			m.performance
				? `${m.performance.improvements.length} / ${m.performance.regressions.length}`
				: "not yet measured"
		),
		"",
	]

	const latest = months.at(-1)
	if (latest) {
		lines.push(`## ${latest.label} in detail`, "")
		lines.push(
			`**Contributors:** ${latest.prs ? latest.prs.contributors.join(", ") || "none" : NOT_MEASURED}` +
				(latest.prs?.bots.length
					? ` (bots, apps and deleted accounts, not counted: ${latest.prs.bots.join(", ")})`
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
		if (latest.performance) {
			for (const side of /** @type {const} */ (["improvements", "regressions"])) {
				const items = latest.performance[side]
				lines.push(
					`**Performance ${side}** since the last report:`,
					"",
					...(items.length ? items.map(item => `- ${item}`) : ["none"]),
					""
				)
			}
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
			for (const [check, count] of latest.ci.failuresByCheck) {
				lines.push(`| ${check} | ${count} |`)
			}
		}
		lines.push("")
	}

	if (sinceLast) {
		lines.push(
			`## Performance since the last report (${sinceLast.at.toISOString().slice(0, 10)})`,
			""
		)
		for (const [heading, items] of /** @type {const} */ ([
			["Improvements", sinceLast.improvements],
			["Regressions", sinceLast.regressions],
		])) {
			lines.push(
				`**${heading}**`,
				"",
				...(items.length ? items.map(item => `- ${item}`) : ["none"]),
				""
			)
		}
	}

	lines.push(
		"## Definitions",
		"",
		"- **Merged PRs:** PRs merged into `dev` in the month.",
		"- **Contributors:** people who authored at least one merged PR. Bots, GitHub Apps and deleted accounts are listed separately.",
		"- **Agent PR:** a Claude co-author trailer (`Co-Authored-By: Claude … <noreply@anthropic.com>`) in the PR or its commits, a Claude Code footer, or the `agent` label.",
		'- **Revert rate:** only `Revert "…"` commits: a PR titled `Revert "…"` (however it was merged), or a `Revert "…"` commit pushed straight to `dev`, divided by merged PRs. Follow-up fixes are not included.',
		"- **Guardrails:** custom lint rules in `tooling/eslint` + restriction entries (each `message:` in an ESLint config) + structural test cases (each `it`/`it.each` in the files listed in the script). A count, not a judgement.",
		"- **`eslint-disable` directives:** a raw count of comment directives in tracked source, at the end of the month.",
		"- **Comment lines:** lines starting with `//`, `/*` or `*` in TypeScript, JavaScript and Dart files.",
		"- **CI failures by check:** failed jobs in the CI workflow's runs created in the month, every attempt included (a flaky job re-run to green still counts). Pre-push runs locally and is not measured.",
		"- **CI minutes:** wall-clock duration of the CI workflow's runs created in the month (parallel jobs bill more). A proxy for verification cost.",
		`- **Performance:** the last CI performance run on \`dev\` in the month against the last one before the month. Route sizes count from ${BUNDLE_NOISE * 100}%; timings count past the run's warning threshold and floor. Run results are kept 90 days, so older months show "not yet measured".`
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

/** @param {Date} date */
const stamp = date => `${date.toISOString().slice(0, 19)}Z`

/** `from..to` with the end second included, in UTC. @param {Month} month */
const window = month => `${stamp(month.from)}..${stamp(new Date(month.to.getTime() - 1000))}`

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
		if (paths.includes(path) || isEslintConfig(path)) {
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
	const query = `repo:${repo} is:pr is:merged base:dev merged:${window(month)}`
	const pages = run("gh", [
		"api",
		"graphql",
		"--paginate",
		"-f",
		`q=${query}`,
		"-f",
		"query=query($q: String!, $endCursor: String) { search(query: $q, type: ISSUE, first: 25, after: $endCursor) { pageInfo { hasNextPage endCursor } nodes { ... on PullRequest { number title body author { __typename login } labels(first: 20) { nodes { name } } commits(first: 100) { nodes { commit { message } } } } } } }",
		"--jq",
		// GitHub Apps come back as Bot with a bare login; mark them like the REST API does.
		'.data.search.nodes[] | {number, title, body, author: (if .author.__typename == "Bot" then "app/" + .author.login else (.author.login // "ghost") end), labels: [.labels.nodes[] | {name}], messages: [.commits.nodes[].commit.message]}',
	])
	return pages
		.split("\n")
		.filter(Boolean)
		.map(line => {
			const pr =
				/** @type {{ number: number, title: string, body: string, author: string, labels: Array<{ name: string }>, messages: string[] }} */ (
					parseJson(line)
				)
			return {
				number: pr.number,
				title: pr.title,
				author: pr.author,
				isAgent: isAgentPr(
					{ number: pr.number, title: pr.title, url: "", body: pr.body, labels: pr.labels },
					pr.messages
				),
			}
		})
}

/** @param {string} ref @param {Month} month @param {string[]} prTitles */
function revertsIn(ref, month, prTitles) {
	const subjects = run("git", [
		"log",
		"--first-parent",
		`--since=${month.from.toISOString()}`,
		`--until=${month.to.toISOString()}`,
		"--format=%s",
		ref,
	])
	return revertCount(subjects.split("\n"), prTitles)
}

/** The workflow whose jobs are the gates (`.github/workflows/ci.yml`). */
const CI_WORKFLOW = "ci.yml"

/** Remaining core REST calls for this token. */
function rateRemaining() {
	return Number(run("gh", ["api", "rate_limit", "--jq", ".resources.core.remaining"]).trim())
}

/** @param {string} repo @param {Month} month @param {number | null} mergedPrs */
function ciIn(repo, month, mergedPrs) {
	const base = `repos/${repo}/actions/workflows/${CI_WORKFLOW}/runs?created=${window(month)}`
	const total = Number(run("gh", ["api", `${base}&per_page=1`, "--jq", ".total_count"]).trim())
	// The runs list stops at 1000 results for a filtered query.
	const truncatedAt = total > 1000 ? 1000 : undefined
	const listed = run("gh", [
		"api",
		"--paginate",
		`${base}&per_page=100`,
		"--jq",
		'.workflow_runs[] | select(.status == "completed") | {id, name, conclusion, run_attempt}',
	])
		.split("\n")
		.filter(Boolean)
		.map(
			line =>
				/** @type {{ id: number, name: string, conclusion: string | null, run_attempt: number }} */ (
					parseJson(line)
				)
		)
	// One timing call per run. Leave headroom for the other calls; past it, the
	// rest of the month is reported as not timed rather than failing the run.
	let budget = rateRemaining() - 50
	let skipped = 0
	const timed = []
	for (const r of listed) {
		if (budget <= 0) {
			skipped++
			continue
		}
		budget--
		try {
			// updated_at moves long after a run ends (log clean-up), so ask for
			// the run's own wall-clock duration.
			const ms = Number(
				run("gh", [
					"api",
					`repos/${repo}/actions/runs/${r.id}/timing`,
					"--jq",
					".run_duration_ms // 0",
				]).trim()
			)
			timed.push({ id: r.id, conclusion: r.conclusion, minutes: ms / 60000 })
		} catch {
			skipped++
		}
	}
	/** @type {string[]} */
	const failedJobs = []
	let jobLookupsFailed = 0
	// A failed run, or one that was re-run (a flaky job retried to green): read
	// every attempt's jobs, not only the latest.
	for (const r of listed.filter(r => r.conclusion === "failure" || r.run_attempt > 1)) {
		const jobs = attempt(`jobs of run ${r.id}`, () =>
			run("gh", [
				"api",
				"--paginate",
				`repos/${repo}/actions/runs/${r.id}/jobs?filter=all&per_page=100`,
				"--jq",
				'.jobs[] | select(.conclusion == "failure") | .name',
			])
		)
		if (jobs === null) jobLookupsFailed++
		for (const job of (jobs ?? "").split("\n").filter(Boolean)) {
			failedJobs.push(`${r.name} / ${job}`)
		}
	}
	return summarizeCi(timed, failedJobs, mergedPrs, { skipped, truncatedAt, jobLookupsFailed })
}

/** The artifact each CI performance run on dev uploads. */
const PERFORMANCE_ARTIFACT = "performance-results"

/**
 * This repository's runs on dev that uploaded results, oldest first. A fork can
 * name its branch `dev` and upload an artifact of the same name, so the head
 * repository has to be this one.
 *
 * @param {PerformanceArtifact[]} artifacts
 * @returns {Array<{ at: Date, id: number }>}
 */
export function performanceRuns(artifacts) {
	return artifacts
		.filter(
			({ expired, workflow_run: from }) =>
				!expired && from.head_branch === "dev" && from.head_repository_id === from.repository_id
		)
		.map(artifact => ({ at: new Date(artifact.created_at), id: artifact.workflow_run.id }))
		.sort((a, b) => a.at.getTime() - b.at.getTime())
}

/**
 * The month's last run and the last one before the month, or null when there
 * are not both.
 *
 * @param {Array<{ at: Date, id: number }>} runs oldest first
 * @param {Month} month
 * @returns {[number, number] | null} previous, current
 */
export function runsToCompare(runs, month) {
	const current = runs.filter(run => run.at >= month.from && run.at < month.to).at(-1)
	const previous = runs.filter(run => run.at < month.from).at(-1)
	return current && previous ? [previous.id, current.id] : null
}

/**
 * The newest run, and the newest one that existed at the last report.
 *
 * @param {Array<{ at: Date, id: number }>} runs oldest first
 * @param {Date} lastReport
 * @returns {[number, number] | null} previous, current
 */
export function runsSince(runs, lastReport) {
	const previous = runs.filter(run => run.at <= lastReport).at(-1)
	const current = runs.filter(run => run.at > lastReport).at(-1)
	return current && previous ? [previous.id, current.id] : null
}

/** When the report workflow last succeeded, not counting this run. @param {string} repo */
function lastReportAt(repo) {
	const at = run("gh", [
		"api",
		`repos/${repo}/actions/workflows/metrics-report.yml/runs?status=success&per_page=5`,
		"--jq",
		`[.workflow_runs[] | select(.id != ${Number(process.env.GITHUB_RUN_ID ?? 0)})][0].created_at // ""`,
	]).trim()
	return at ? new Date(at) : null
}

/** @param {string} repo */
function performanceArtifacts(repo) {
	return run("gh", [
		"api",
		"--paginate",
		`repos/${repo}/actions/artifacts?name=${PERFORMANCE_ARTIFACT}&per_page=100`,
		"--jq",
		".artifacts[] | {created_at, expired, workflow_run}",
	])
		.split("\n")
		.filter(Boolean)
		.map(line => /** @type {PerformanceArtifact} */ (parseJson(line)))
}

/**
 * @param {string} repo
 * @param {number} runId
 * @returns {PerformanceResults}
 */
function performanceResults(repo, runId) {
	const directory = mkdtempSync(join(tmpdir(), "performance-"))
	try {
		run("gh", [
			"run",
			"download",
			String(runId),
			"--repo",
			repo,
			"--name",
			PERFORMANCE_ARTIFACT,
			"--dir",
			directory,
		])
		return /** @type {PerformanceResults} */ (
			parseJson(readFileSync(join(directory, "results.json"), "utf8"))
		)
	} finally {
		rmSync(directory, { recursive: true, force: true })
	}
}

/** @param {string[]} args */
function parseMonths(args) {
	if (args.length === 0) return 6
	const value = args[1] ?? ""
	if (args.length === 2 && args[0] === "--months" && /^\d+$/.test(value)) {
		const months = Number(value)
		if (months >= 1 && months <= 24) return months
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
	const runs = attempt("performance runs", () => performanceRuns(performanceArtifacts(repo))) ?? []
	for (const month of monthWindows(new Date(), count)) {
		const pair = runsToCompare(runs, month)
		const prList = attempt(`${month.label} PRs`, () => prsIn(repo, month))
		const prs = prList ? summarizePrs(prList) : null
		const prTitles = prList ? prList.map(pr => pr.title) : null
		const rev = attempt(`${month.label} revision`, () => revisionAt(month.to, ref))
		reports.push({
			label: month.label,
			performance: pair
				? attempt(`${month.label} performance`, () =>
						diffPerformance(performanceResults(repo, pair[0]), performanceResults(repo, pair[1]))
					)
				: null,
			prs,
			reverts: prTitles
				? attempt(`${month.label} reverts`, () => revertsIn(ref, month, prTitles))
				: null,
			guardrails: rev
				? attempt(`${month.label} guardrails`, () =>
						countGuardrails(filesAt(rev, STRUCTURAL_TEST_FILES))
					)
				: null,
			escapes: rev ? attempt(`${month.label} eslint-disable`, () => escapesAt(rev)) : null,
			comments: rev ? attempt(`${month.label} comments`, () => commentsAt(rev)) : null,
			ci: attempt(`${month.label} CI`, () => ciIn(repo, month, prs ? prs.merged : null)),
		})
	}
	const sinceLast = attempt("performance since the last report", () => {
		const at = lastReportAt(repo)
		const pair = at && runsSince(runs, at)
		if (!at || !pair) return null
		const diff = diffPerformance(
			performanceResults(repo, pair[0]),
			performanceResults(repo, pair[1])
		)
		return { at, ...diff }
	})
	process.stdout.write(renderReport(reports, new Date(), sinceLast))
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
