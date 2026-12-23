import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, it } from "node:test"
import { fileURLToPath } from "node:url"

import { createRecorder } from "../packages/e2e-web/proof/journey.ts"
import {
	collectRun,
	fileIssues,
	fingerprint,
	issueFor,
	redact,
	renderRunSummary,
} from "./post-deploy-report.mjs"

const context = {
	sha: "0123456789abcdef",
	runUrl: "https://x/runs/1",
	artifactUrl: "https://x/artifacts/2",
}
const ok = { ready: "success", journeys: "success", property: "success", perf: "success" }

const root = join(fileURLToPath(import.meta.url), "../..")
const read = (/** @type {string} */ path) => readFileSync(join(root, path), "utf8")
const workflow = () => read(".github/workflows/post-deploy.yml")

/** @param {Record<string, unknown>} files */
function workspace(files) {
	const root = mkdtempSync(join(tmpdir(), "post-deploy-"))
	for (const [path, value] of Object.entries(files)) {
		mkdirSync(join(root, path, ".."), { recursive: true })
		writeFileSync(join(root, path), JSON.stringify(value))
	}
	return root
}

const summary = (/** @type {string} */ id, /** @type {string} */ status) => ({
	featureId: id,
	status,
	failedStep: status === "passed" ? null : "Press Save.",
	steps: [
		{ title: "Open it.", status: "passed" },
		{ title: "Press Save.", status },
	],
	consoleErrors: status === "passed" ? [] : ["boom hunter2-secret-value"],
})

const files = {
	".artifacts/proof/selected.json": ["login", "todos", "never-ran"],
	".artifacts/proof/skipped.json": ["retry-dashboard"],
	".artifacts/proof/login/run-a/summary.json": summary("login", "passed"),
	".artifacts/proof/todos/run-a/summary.json": summary("todos", "failed"),
	".artifacts/post-deploy/property.json": {
		suites: [
			{
				specs: [],
				suites: [
					{
						specs: [
							{ title: "todos hold under random actions", ok: false },
							{ title: "passes", ok: true },
						],
					},
				],
			},
		],
	},
	".artifacts/performance/results.json": { regressions: ["login lcp"] },
}

function withRun(
	/** @type {Record<string, unknown>} */ input,
	/** @type {Record<string, string>} */ outcomes,
	/** @type {(run: ReturnType<typeof collectRun>) => void} */ use
) {
	const root = workspace(input)
	try {
		use(collectRun(root, outcomes))
	} finally {
		rmSync(root, { recursive: true, force: true })
	}
}

describe("collecting a post-deploy run", () => {
	it("finds every distinct failure and lists what ran and what did not", () => {
		withRun(files, { ...ok, journeys: "failure" }, run => {
			assert.deepEqual(
				run.failures.map(f => `${f.feature}: ${f.step}`),
				[
					"todos: Press Save.",
					"never-ran: no result",
					"ui-property: todos hold under random actions",
					"performance: login lcp",
				]
			)
			assert.deepEqual(run.ran, ["login", "todos"])
			assert.deepEqual(run.skipped, ["retry-dashboard"])
		})
	})

	it("reports a stage that failed without leaving any result", () => {
		withRun({}, { ...ok, journeys: "failure", property: "failure", perf: "failure" }, run => {
			assert.deepEqual(
				run.failures.map(f => f.feature),
				["journeys", "ui-property", "performance"]
			)
		})
	})

	it("does not call a stage that never ran a clean one", () => {
		withRun({}, { ...ok, journeys: "skipped" }, run => {
			assert.deepEqual(
				run.failures.map(f => f.feature),
				["journeys"]
			)
		})
	})

	it("files one failure when the environment was not ready, not one per stage", () => {
		const outcomes = {
			ready: "failure",
			journeys: "skipped",
			property: "skipped",
			perf: "skipped",
		}
		withRun({}, outcomes, run => {
			assert.deepEqual(
				run.failures.map(f => f.feature),
				["environment"]
			)
		})
	})

	it("files one failure when most journeys failed", () => {
		const many = Object.fromEntries(
			Array.from({ length: 12 }, (_, i) => [
				`.artifacts/proof/f${i}/run-a/summary.json`,
				summary(`f${i}`, i < 8 ? "failed" : "passed"),
			])
		)
		withRun(many, { ...ok, journeys: "failure" }, run => {
			assert.equal(run.failures.length, 1)
			assert.equal(run.failures[0]?.feature, "journeys")
			assert.equal(run.failures[0]?.detail.length, 8)
		})
	})

	it("files nothing for a run someone cancelled", () => {
		withRun({}, { ...ok, journeys: "cancelled", property: "skipped" }, run =>
			assert.deepEqual(run.failures, [])
		)
		withRun({}, { ...ok, ready: "cancelled" }, run => {
			assert.equal(run.cancelled, true)
			assert.deepEqual(run.failures, [])
			assert.match(renderRunSummary(run, { seconds: 1, sha: "a", issues: [] }), /Cancelled/)
		})
	})

	it("files nothing when the job was cancelled during setup", () => {
		const setup = { ready: "skipped", journeys: "skipped", property: "skipped", perf: "skipped" }
		withRun({}, { ...setup, job: "cancelled" }, run => assert.deepEqual(run.failures, []))
		withRun({}, { ...setup, job: "failure" }, run => assert.equal(run.failures.length, 1))
		assert.match(workflow(), /JOB_STATUS: \$\{\{ job\.status \}\}/)
		assert.match(read(".github/workflows/post-deploy.yml"), /READY_OUTCOME/)
	})

	it("keeps separate issues at five failures, and at exactly half", () => {
		const many = (/** @type {number} */ total, /** @type {number} */ broken) =>
			Object.fromEntries(
				Array.from({ length: total }, (_, i) => [
					`.artifacts/proof/f${i}/run-a/summary.json`,
					summary(`f${i}`, i < broken ? "failed" : "passed"),
				])
			)
		for (const [total, broken] of [
			[6, 5],
			[12, 6],
		]) {
			withRun(many(total ?? 0, broken ?? 0), { ...ok, journeys: "failure" }, run =>
				assert.equal(run.failures.length, broken)
			)
		}
	})

	it("names the broken invariant and keeps the seed and counterexample", () => {
		const report = (/** @type {string} */ message) => ({
			".artifacts/post-deploy/property.json": {
				suites: [
					{
						specs: [
							{
								title: "todos",
								ok: false,
								tests: [{ results: [{ error: { message } }] }],
							},
						],
					},
				],
			},
		})
		const message =
			"Property failed after 3 tests\n{ seed: 42 }\nstep 2 add: rows equal created minus deleted"
		/** @type {string[]} */
		const prints = []
		for (const text of [
			message,
			message.replace("step 2 add", "step 5 toggle"),
			"console errors",
		]) {
			withRun(report(text), { ...ok, property: "failure" }, run => {
				const [failure] = run.failures
				assert.ok(failure)
				prints.push(fingerprint(failure))
				if (text === message) assert.match(failure.detail.join("\n"), /seed: 42/)
			})
		}
		assert.equal(prints[0], prints[1])
		assert.notEqual(prints[0], prints[2])
	})

	it("lists journeys that only passed on a retry", () => {
		const flaky = {
			".artifacts/proof/login/run-a/summary.json": { ...summary("login", "passed"), attempt: 1 },
		}
		withRun(flaky, ok, run => {
			assert.deepEqual(run.flaky, ["login"])
			assert.match(renderRunSummary(run, { seconds: 1, sha: "a", issues: [] }), /retry: login/)
		})
	})

	it("lists the steps of a summary as the proof recorder writes it", async () => {
		const recorder = createRecorder(
			{ id: "todos", steps: ["Open it.", "Press Save."] },
			async () => {}
		)
		await recorder.step(async () => {})
		await assert.rejects(recorder.step(() => Promise.reject(new Error("no"))))
		withRun(
			{ ".artifacts/proof/todos/run-a/summary.json": recorder.summary },
			{ ...ok, journeys: "failure" },
			run => assert.deepEqual(run.failures[0]?.steps, ["passed: Open it.", "failed: Press Save."])
		)
	})

	it("is clean when everything passed", () => {
		withRun({ ".artifacts/proof/login/run-a/summary.json": summary("login", "passed") }, ok, run =>
			assert.deepEqual(run.failures, [])
		)
	})
})

describe("an issue", () => {
	const failure = {
		feature: "todos",
		step: "Press Save.",
		steps: ["passed: Open it.", "failed: Press Save."],
		detail: ["boom hunter2-secret-value"],
	}

	it("carries the feature, steps, trace link and build, with secrets removed", () => {
		const issue = issueFor(failure, context, ["hunter2-secret-value"])
		assert.match(issue.title, /todos/)
		for (const part of [
			"todos",
			"failed: Press Save.",
			context.artifactUrl,
			context.runUrl,
			context.sha,
			`Fingerprint: ${fingerprint(failure)}`,
		]) {
			assert.ok(issue.description.includes(part), part)
		}
		assert.doesNotMatch(issue.description, /hunter2/)
	})

	it("identifies the same failure across builds and tells different ones apart", () => {
		assert.equal(fingerprint(failure), fingerprint({ ...failure, detail: ["other"] }))
		assert.notEqual(fingerprint(failure), fingerprint({ ...failure, step: "Open it." }))
		assert.match(fingerprint(failure), /^[0-9a-f]{12}$/)
	})

	it("also removes a secret that was encoded on the way", () => {
		const secret = 'ab+c/d="e"'
		const text = `${encodeURIComponent(secret)} ${JSON.stringify(secret)}`
		assert.doesNotMatch(redact(text, [secret]), /ab/)
	})

	it("ignores blank secrets rather than blanking the text", () => {
		assert.equal(redact("abc", ["", " "]), "abc")
	})
})

describe("filing", () => {
	const failures = ["a", "b"].map(feature => ({ feature, step: "s", steps: [], detail: [] }))

	/** @param {string[]} open fingerprints that already have an open issue */
	function linear(open) {
		/** @type {{ query: string, variables: Record<string, any> }[]} */
		const calls = []
		const gql = async (
			/** @type {string} */ query,
			/** @type {Record<string, any>} */ variables
		) => {
			calls.push({ query, variables })
			if (query.includes("query Team")) {
				return {
					teams: {
						nodes: [
							{
								id: "team-1",
								states: {
									nodes: [
										{ id: "backlog", type: "backlog" },
										{ id: "triage", type: "triage" },
									],
								},
							},
						],
					},
				}
			}
			if (query.includes("query Open")) {
				const found = open.some(print => variables.filter.description.contains.includes(print))
				return { issues: { nodes: found ? [{ identifier: "open-issue" }] : [] } }
			}
			return { issueCreate: { success: true, issue: { identifier: "new-issue" } } }
		}
		return { calls, gql }
	}

	it("creates one Triage issue per new failure and none for an open one", async () => {
		const { calls, gql } = linear([fingerprint(/** @type {any} */ (failures[0]))])
		const filed = await fileIssues(failures, context, { gql, team: "ENG", secrets: [] })
		assert.deepEqual(filed, [
			{ feature: "a", issue: "open-issue", created: false },
			{ feature: "b", issue: "new-issue", created: true },
		])
		const created = calls.filter(c => c.query.includes("mutation"))
		assert.equal(created.length, 1)
		assert.equal(created[0]?.variables.input.stateId, "triage")
		assert.equal(created[0]?.variables.input.teamId, "team-1")
		// Only open issues count as duplicates.
		const search = calls.find(c => c.query.includes("query Open"))
		assert.deepEqual(search?.variables.filter.state, { type: { nin: ["completed", "canceled"] } })
	})

	it("fails loudly for an unknown team or a refused creation", async () => {
		await assert.rejects(
			fileIssues(failures, context, {
				gql: async () => ({ teams: { nodes: [] } }),
				team: "NOPE",
				secrets: [],
			}),
			/NOPE/
		)
		const { gql } = linear([])
		await assert.rejects(
			fileIssues(failures, context, {
				gql: async (query, variables) =>
					query.includes("mutation") ? { issueCreate: { success: false } } : gql(query, variables),
				team: "ENG",
				secrets: [],
			}),
			/create/
		)
	})
})

describe("the job summary", () => {
	it("records the journeys run, the skipped ones, failures and the duration", () => {
		const text = renderRunSummary(
			{ ran: ["login", "todos"], skipped: ["retry-dashboard"], flaky: [], failures: [] },
			{ seconds: 754, sha: context.sha, issues: [] }
		)
		assert.match(text, /2 journeys run/)
		assert.match(text, /12m 34s/)
		assert.match(text, /retry-dashboard/)
		assert.match(text, /No failures/)
	})
})

describe("the workflow", () => {
	it("follows a successful staging deploy, by the name that workflow has", () => {
		const [, name = ""] = /^name: (.+)$/m.exec(read(".github/workflows/deploy-staging.yml")) ?? []
		assert.ok(workflow().includes(`workflows: ["${name}"]`), name)
		assert.match(workflow(), /workflow_run\.conclusion == 'success'/)
		assert.match(workflow(), /workflow_run\.head_branch == 'staging'/)
	})

	it("runs every journey, the longer seeded property test and the staging performance check", () => {
		assert.match(workflow(), /pnpm app:prove --all/)
		assert.match(workflow(), /todos under random user actions/)
		assert.match(workflow(), /E2E_PROPERTY_RUNS: 25/)
		assert.match(workflow(), /E2E_PROPERTY_SEED: \$\{\{ github\.run_id \}\}/)
		assert.match(workflow(), /perf vitals/)
		assert.match(workflow(), /PERF_BASELINE: staging/)
		assert.match(workflow(), /node scripts\/post-deploy-report\.mjs/)
	})

	it("keeps staging secrets out of rehearsals and unencrypted artifacts out of the run", () => {
		for (const line of workflow().split("\n")) {
			if (!line.includes("secrets.")) continue
			assert.match(line, /target == 'staging' && secrets\./, line)
		}
		const uploads = workflow().match(/path: (.+)/g) ?? []
		assert.deepEqual(uploads, ["path: post-deploy-traces.tar.gz.enc"])
		assert.match(workflow(), /openssl enc -aes-256-cbc -pbkdf2/)
	})

	it("never falls back to a local address when the target is staging", () => {
		for (const line of workflow().split("\n")) {
			if (!line.includes("vars.STAGING_")) continue
			assert.match(line, /\|\| needs\.plan\.outputs\.target != 'staging' && 'http/, line)
		}
	})

	it("starts nothing until staging is reachable with the limits the run needs", () => {
		assert.match(workflow(), /id: ready/)
		assert.match(workflow(), /x-ratelimit-limit/)
		assert.equal(workflow().match(/steps\.ready\.outcome == 'success'/g)?.length, 3)
		assert.match(workflow(), /READY_OUTCOME: \$\{\{ steps\.ready\.outcome \}\}/)
		assert.doesNotMatch(workflow(), /E2E_ALLOW_DEFAULT_THROTTLE/)
	})

	it("names a real commit as the build, also on a pull request", () => {
		assert.match(
			workflow(),
			/BUILD_SHA: \$\{\{ github\.event\.workflow_run\.head_sha \|\| github\.event\.pull_request\.head\.sha \|\| github\.sha \}\}/
		)
	})

	it("skips a deployed commit that predates it, and runs against staging only from staging", () => {
		assert.match(workflow(), /test -f scripts\/post-deploy-report\.mjs/)
		assert.match(workflow(), /github\.ref == 'refs\/heads\/staging'/)
		assert.match(workflow(), /--retries=0/)
		assert.match(workflow(), /inputs\.target \|\| 'staging'/)
		assert.match(workflow(), /if: \$\{\{ always\(\)/)
	})

	it("creates issues only for staging, with a read-only token and pinned actions", () => {
		assert.match(workflow(), /DRY_RUN: \$\{\{ needs\.plan\.outputs\.target != 'staging' \}\}/)
		assert.doesNotMatch(workflow(), /: write/)
		for (const [, ref] of workflow().matchAll(/uses: (\S+)/g)) {
			assert.match(ref ?? "", /@[0-9a-f]{40}$/, ref)
		}
	})
})
