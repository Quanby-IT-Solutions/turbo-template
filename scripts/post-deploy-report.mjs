#!/usr/bin/env node
/**
 * Turns the results of a post-deploy run into a job summary and Linear issues.
 *
 *   node scripts/post-deploy-report.mjs
 *
 * Reads JOB_STATUS, READY_OUTCOME, JOURNEYS_OUTCOME, PROPERTY_OUTCOME, PERF_OUTCOME, BUILD_SHA, RUN_URL,
 * ARTIFACT_URL, STARTED_AT (epoch seconds), LINEAR_API_KEY, LINEAR_TEAM_KEY and
 * DRY_RUN. With DRY_RUN=true the issues are printed instead of created.
 * Exits 1 when the run found a failure.
 */
import { createHash } from "node:crypto"
import { appendFileSync, existsSync, readdirSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const API = "https://api.linear.app/graphql"
const SECRET_VARIABLES = [
	"E2E_ADMIN_PASSWORD",
	"E2E_TEST_PASSWORD",
	"E2E_TEST_PASSWORD_B",
	"LINEAR_API_KEY",
	"STAGING_ARTIFACT_KEY",
]

/**
 * @typedef {{ feature: string, step: string, steps: string[], detail: string[] }} Failure
 * @typedef {{ ran: string[], skipped: string[], flaky: string[], failures: Failure[], cancelled?: boolean }} Run
 * @typedef {{ sha: string, runUrl: string, artifactUrl?: string }} Context
 * @typedef {(query: string, variables: Record<string, unknown>) => Promise<any>} Gql
 */

/** @returns {any} */
function readJson(/** @type {string} */ file) {
	return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null
}

/** @returns {Failure} */
function bare(/** @type {string} */ feature, /** @type {string} */ step) {
	return { feature, step, steps: [], detail: [] }
}

/** Above this many failed journeys, and more than half, something shared broke. */
const MASS_FAILURE = 5

/**
 * @param {string} dir
 * @returns {{ ran: string[], flaky: string[], failures: Failure[] }}
 */
function journeys(dir) {
	/** @type {string[]} */
	const ran = []
	/** @type {string[]} */
	const flaky = []
	/** @type {Failure[]} */
	const failures = []
	if (!existsSync(dir)) return { ran, flaky, failures }
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (!entry.isDirectory()) continue
		const run = readdirSync(join(dir, entry.name)).sort().at(-1)
		const summary = run ? readJson(join(dir, entry.name, run, "summary.json")) : null
		if (!summary) continue
		ran.push(summary.featureId)
		if (summary.status === "passed") {
			if (summary.attempt) flaky.push(summary.featureId)
			continue
		}
		failures.push({
			feature: summary.featureId,
			step: summary.failedStep ?? "unknown step",
			steps: (summary.steps ?? []).map(
				(/** @type {{ title: string, status: string }} */ s) => `${s.status}: ${s.title}`
			),
			detail: (summary.consoleErrors ?? []).slice(0, 5),
		})
	}
	// Selected but without a result: the run was cut off.
	for (const id of readJson(join(dir, "selected.json")) ?? []) {
		if (!ran.includes(id)) failures.push(bare(id, "no result"))
	}
	const sorted = { ran: ran.sort(), flaky: flaky.sort() }
	if (failures.length <= MASS_FAILURE || failures.length * 2 <= ran.length) {
		return { ...sorted, failures }
	}
	// One issue, not one per journey: an outage or a changed password, not many bugs.
	return {
		...sorted,
		failures: [
			{
				...bare("journeys", "most journeys failed"),
				detail: failures.map(f => `${f.feature}: ${f.step}`),
			},
		],
	}
}

/** Failed tests in a Playwright JSON report. */
function failedSpecs(/** @type {any} */ suite) {
	/** @type {any[]} */
	const specs = (suite?.specs ?? []).filter((/** @type {any} */ spec) => spec.ok === false)
	for (const child of suite?.suites ?? []) specs.push(...failedSpecs(child))
	return specs
}

/** The invariant that broke, so different bugs do not share one issue. */
const INVARIANTS = /rows equal created minus deleted|console errors|a blank title must not be sent/

/** @returns {Failure} */
function propertyFailure(/** @type {any} */ spec) {
	const message = String(spec.tests?.[0]?.results?.at(-1)?.error?.message ?? "")
	const invariant = INVARIANTS.exec(message)?.[0]
	return {
		...bare("ui-property", invariant ? `${spec.title}: ${invariant}` : spec.title),
		// Holds the seed and the shrunk counterexample.
		detail: message ? message.split("\n").slice(0, 30) : [],
	}
}

/**
 * @param {string} root
 * @param {Record<string, string | undefined>} outcomes of the three stages
 * @returns {Run}
 */
export function collectRun(root, outcomes) {
	const proof = join(root, ".artifacts/proof")
	const web = journeys(proof)
	const property = failedSpecs(readJson(join(root, ".artifacts/post-deploy/property.json"))).map(
		propertyFailure
	)
	const performance = (
		readJson(join(root, ".artifacts/performance/results.json"))?.regressions ?? []
	).map((/** @type {string} */ metric) => bare("performance", metric))

	const failures = []
	const skipped = readJson(join(proof, "skipped.json")) ?? []
	// Someone stopped the run. What it did not get to is not a finding.
	if (Object.values(outcomes).includes("cancelled")) {
		return { ran: web.ran, skipped, flaky: web.flaky, failures: [], cancelled: true }
	}
	// Nothing else could run, so their silence says nothing of its own.
	if (outcomes.ready !== "success") {
		return {
			ran: [],
			skipped,
			flaky: [],
			failures: [bare("environment", "the run could not start")],
		}
	}
	const stages = /** @type {const} */ ([
		["journeys", "journeys", web.failures],
		["property", "ui-property", property],
		["perf", "performance", performance],
	])
	for (const [stage, feature, found] of stages) {
		failures.push(...found)
		// A stage that broke, or never started, without saying what failed.
		if (outcomes[stage] !== "success" && found.length === 0) {
			failures.push(bare(feature, "the stage did not finish"))
		}
	}
	return { ran: web.ran, skipped, flaky: web.flaky, failures }
}

/** The same failure on a later build has the same fingerprint. */
export function fingerprint(/** @type {Failure} */ failure) {
	return createHash("sha256")
		.update(`${failure.feature}|${failure.step}`)
		.digest("hex")
		.slice(0, 12)
}

export function redact(/** @type {string} */ text, /** @type {string[]} */ secrets) {
	return secrets
		.filter(secret => secret.trim())
		.flatMap(secret => [secret, encodeURIComponent(secret), JSON.stringify(secret).slice(1, -1)])
		.reduce((clean, form) => clean.replaceAll(form, "[redacted]"), text)
}

/**
 * @param {Failure} failure
 * @param {Context} context
 * @param {string[]} secrets
 */
export function issueFor(failure, context, secrets) {
	const description = [
		`Found by the post-deploy run on staging.`,
		"",
		`- Feature: \`${failure.feature}\``,
		`- Failed at: ${failure.step}`,
		`- Build: \`${context.sha}\``,
		`- Run: ${context.runUrl}`,
		`- Trace (encrypted): ${context.artifactUrl || "none was uploaded"}`,
		...(failure.steps.length ? ["", "Steps:", ...failure.steps.map(s => `1. ${s}`)] : []),
		...(failure.detail.length
			? ["", "Detail:", "```", ...failure.detail.map(line => line.slice(0, 500)), "```"]
			: []),
		"",
		`Fingerprint: ${fingerprint(failure)}`,
	].join("\n")
	return {
		title: redact(`[staging] ${failure.feature}: ${failure.step}`, secrets).slice(0, 200),
		description: redact(description, secrets),
	}
}

/**
 * Creates one Triage issue per failure that has no open issue yet.
 * @param {Failure[]} failures
 * @param {Context} context
 * @param {{ gql: Gql, team: string, secrets: string[], render?: typeof issueFor }} linear
 */
export async function fileIssues(failures, context, { gql, team, secrets, render = issueFor }) {
	const found = await gql(
		`query Team($key: String!) {
		   teams(filter: { key: { eq: $key } }) { nodes { id states { nodes { id type } } } }
		 }`,
		{ key: team }
	)
	const node = found.teams.nodes[0]
	if (!node) throw new Error(`No Linear team with key ${team}`)
	const states = /** @type {{ id: string, type: string }[]} */ (node.states.nodes)
	const state = states.find(s => s.type === "triage") ?? states.find(s => s.type === "backlog")
	if (!state) throw new Error(`Team ${team} has no Triage or Backlog state`)

	const filed = []
	for (const failure of failures) {
		const open = await gql(
			`query Open($filter: IssueFilter!) { issues(first: 1, filter: $filter) { nodes { identifier } } }`,
			{
				filter: {
					team: { id: { eq: node.id } },
					description: { contains: `Fingerprint: ${fingerprint(failure)}` },
					state: { type: { nin: ["completed", "canceled"] } },
				},
			}
		)
		const existing = open.issues.nodes[0]
		if (existing) {
			filed.push({ feature: failure.feature, issue: existing.identifier, created: false })
			continue
		}
		const result = await gql(
			`mutation Create($input: IssueCreateInput!) {
			   issueCreate(input: $input) { success issue { identifier } }
			 }`,
			{ input: { teamId: node.id, stateId: state.id, ...render(failure, context, secrets) } }
		)
		if (!result.issueCreate.success) throw new Error(`Linear did not create ${failure.feature}`)
		filed.push({
			feature: failure.feature,
			issue: result.issueCreate.issue.identifier,
			created: true,
		})
	}
	return filed
}

/**
 * @param {Run} run
 * @param {{ seconds: number, sha: string, issues: { feature: string, issue: string, created: boolean }[] }} extra
 */
export function renderRunSummary(run, { seconds, sha, issues }) {
	const minutes = Math.floor(seconds / 60)
	return [
		"## Post-deploy run",
		"",
		`Build \`${sha}\`. ${run.ran.length} journeys run in ${minutes}m ${seconds % 60}s.`,
		...(run.skipped.length
			? ["", `Skipped, they need a deliberately broken app: ${run.skipped.join(", ")}.`]
			: []),
		"",
		run.cancelled
			? "Cancelled before it finished. Nothing was filed."
			: run.failures.length === 0
				? "No failures."
				: [
						"| Failed | At |",
						"|---|---|",
						...run.failures.map(f => `| ${f.feature} | ${f.step} |`),
					].join("\n"),
		...(issues.length
			? [
					"",
					...issues.map(
						i => `- ${i.feature}: ${i.issue}${i.created ? "" : " (already open, not refiled)"}`
					),
				]
			: []),
		...(run.flaky.length ? ["", `Passed only on a retry: ${run.flaky.join(", ")}.`] : []),
		"",
		`Journeys: ${run.ran.join(", ") || "none"}.`,
	].join("\n")
}

/** @returns {Gql} */
export function linearApi(/** @type {string} */ key) {
	return async (query, variables) => {
		const response = await fetch(API, {
			method: "POST",
			headers: { "Content-Type": "application/json", "Authorization": key },
			body: JSON.stringify({ query, variables }),
		})
		const body = /** @type {{ data?: unknown, errors?: { message: string }[] }} */ (
			await response.json()
		)
		if (!response.ok || body.errors) {
			throw new Error(`Linear: ${body.errors?.map(e => e.message).join("; ") ?? response.status}`)
		}
		return body.data
	}
}

async function main() {
	const env = process.env
	const run = collectRun(process.cwd(), {
		job: env.JOB_STATUS,
		ready: env.READY_OUTCOME,
		journeys: env.JOURNEYS_OUTCOME,
		property: env.PROPERTY_OUTCOME,
		perf: env.PERF_OUTCOME,
	})
	const context = {
		sha: env.BUILD_SHA ?? "unknown",
		runUrl: env.RUN_URL ?? "",
		artifactUrl: env.ARTIFACT_URL,
	}
	const secrets = SECRET_VARIABLES.map(name => env[name] ?? "")
	const seconds = env.STARTED_AT ? Math.round(Date.now() / 1000 - Number(env.STARTED_AT)) : 0
	const publish = (/** @type {Awaited<ReturnType<typeof fileIssues>>} */ issues) => {
		const text = redact(renderRunSummary(run, { seconds, sha: context.sha, issues }), secrets)
		console.log(text)
		if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `${text}\n`)
	}

	if (run.failures.length === 0) return publish([])
	process.exitCode = 1
	if (env.DRY_RUN === "true") {
		for (const failure of run.failures) {
			const issue = issueFor(failure, context, secrets)
			console.log(`\nDRY RUN, would file: ${issue.title}\n${issue.description}`)
		}
		return publish([])
	}
	// The summary is written even when filing fails, so the failures are not lost.
	if (!env.LINEAR_API_KEY || !env.LINEAR_TEAM_KEY) {
		publish([])
		throw new Error("Set the LINEAR_API_KEY secret and the LINEAR_TEAM_KEY variable to file issues")
	}
	try {
		publish(
			await fileIssues(run.failures, context, {
				gql: linearApi(env.LINEAR_API_KEY),
				team: env.LINEAR_TEAM_KEY,
				secrets,
			})
		)
	} catch (error) {
		publish([])
		throw error
	}
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
