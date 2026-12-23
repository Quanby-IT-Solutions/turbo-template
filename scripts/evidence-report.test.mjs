import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, it } from "node:test"
import { fileURLToPath } from "node:url"

import { collectProofs, renderEvidence, summarizeAccess, updateBody } from "./evidence-report.mjs"

const root = join(fileURLToPath(import.meta.url), "../..")
const read = (/** @type {string} */ path) => readFileSync(join(root, path), "utf8")

const links = { run: "https://x/runs/1", proof: "https://x/artifacts/2" }

describe("collecting proofs", () => {
	it("takes each feature's summary, sorted by id", () => {
		const dir = mkdtempSync(join(tmpdir(), "proof-"))
		try {
			for (const [id, status] of [
				["todos", "failed"],
				["login", "passed"],
			]) {
				mkdirSync(join(dir, id, "run-a"), { recursive: true })
				writeFileSync(
					join(dir, id, "run-a", "summary.json"),
					JSON.stringify({
						featureId: id,
						status,
						failedStep: status === "failed" ? "Open it" : null,
					})
				)
			}
			assert.deepEqual(collectProofs(dir), [
				{ id: "login", status: "passed", failedStep: null },
				{ id: "todos", status: "failed", failedStep: "Open it" },
			])
		} finally {
			rmSync(dir, { recursive: true, force: true })
		}
	})

	it("is empty when nothing was proved", () => {
		assert.deepEqual(collectProofs(join(tmpdir(), "no-such-proof-folder")), [])
	})
})

describe("the access suite summary", () => {
	it("counts results and names the failures", () => {
		const jest = {
			numTotalTests: 3,
			numPassedTests: 2,
			numFailedTests: 1,
			testResults: [
				{
					assertionResults: [
						{ status: "passed", fullName: "a" },
						{ status: "failed", fullName: "todo.create rejects anonymous" },
					],
				},
			],
		}
		assert.deepEqual(summarizeAccess(jest), {
			total: 3,
			passed: 2,
			failed: 1,
			failures: ["todo.create rejects anonymous"],
		})
	})

	it("is null when the suite wrote no results, or ran no tests", () => {
		assert.equal(summarizeAccess(null), null)
		assert.equal(
			summarizeAccess({ numTotalTests: 0, numPassedTests: 0, numFailedTests: 0, testResults: [] }),
			null
		)
	})
})

describe("the comment", () => {
	it("lists the proved feature ids and links the artifacts", () => {
		const text = renderEvidence(
			{
				web: { ran: true, features: [{ id: "login", status: "passed", failedStep: null }] },
				access: null,
				featureMap: "passed",
			},
			links
		)
		assert.match(text, /`login` \| passed/)
		assert.ok(text.includes(links.proof))
		assert.ok(text.includes(links.run))
		assert.doesNotMatch(text, /Access suite/)
	})

	it("posts the access counts and failures", () => {
		const text = renderEvidence(
			{
				web: null,
				access: { ran: true, summary: { total: 9, passed: 8, failed: 1, failures: ["x @you"] } },
				featureMap: "passed",
			},
			links
		)
		assert.match(text, /8 passed, 1 failed, of 9/)
		// A name is quoted, so it cannot notify anyone.
		assert.match(text, /`x @you`/)
		assert.doesNotMatch(text, /Web proof/)
	})

	it("keeps a name with a backtick or a pipe inside its code span", () => {
		const text = renderEvidence(
			{
				web: null,
				access: {
					ran: true,
					summary: { total: 1, passed: 0, failed: 1, failures: ["a` @you |\nb"] },
				},
				featureMap: "passed",
			},
			links
		)
		assert.ok(text.includes("- `a  @you   b`"), text)
	})

	it("says so when a suite should have run and produced nothing", () => {
		const text = renderEvidence(
			{
				web: { ran: false, features: [] },
				access: { ran: false, summary: null },
				featureMap: "passed",
			},
			links
		)
		assert.match(text, /Web proof[\s\S]*did not finish/)
		assert.match(text, /Access suite[\s\S]*did not finish/)
	})

	it("says when no mapped feature changed", () => {
		const text = renderEvidence(
			{ web: { ran: true, features: [] }, access: null, featureMap: "passed" },
			links
		)
		assert.match(text, /No mapped feature changed/)
	})

	it("points at the feature map when a route has no entry", () => {
		const text = renderEvidence({ web: null, access: null, featureMap: "failed" }, links)
		assert.match(text, /packages\/e2e-web\/feature-map\.ts/)
	})
})

describe("filling the PR description", () => {
	const section = "<!-- evidence:start -->\nold\n<!-- evidence:end -->"

	it("replaces only what is between the markers", () => {
		const body = `Before\n\n## Evidence\n\n${section}\n\nAfter`
		assert.equal(
			updateBody(body, "new $& text"),
			"Before\n\n## Evidence\n\n<!-- evidence:start -->\nnew $& text\n<!-- evidence:end -->\n\nAfter"
		)
	})

	it("adds the section to a description without one", () => {
		assert.equal(
			updateBody("Before", "new"),
			"Before\n\n## Evidence\n\n<!-- evidence:start -->\nnew\n<!-- evidence:end -->\n"
		)
		assert.match(updateBody("", "new"), /^## Evidence/)
	})

	it("starts from the template, which has the section", () => {
		const template = read(".github/pull_request_template.md")
		assert.match(
			template,
			/## Evidence\n[\s\S]*<!-- evidence:start -->[\s\S]*<!-- evidence:end -->/
		)
	})
})

describe("the workflow", () => {
	const workflow = () => read(".github/workflows/evidence.yml")

	it("proves changed web features and runs the access suite", () => {
		assert.match(workflow(), /pnpm app:prove --changed --start/)
		assert.match(workflow(), /contract-access/)
		assert.match(workflow(), /test:feature-map/)
		assert.match(workflow(), /actions\/upload-artifact@[0-9a-f]{40}/)
	})

	// The service worker journeys exist only in a production build.
	it("starts a production build once, before proving", () => {
		const text = workflow()
		assert.match(text, /turbo run build --filter=@repo\/backend --filter=@repo\/web/)
		assert.ok(text.indexOf("pnpm -F @repo/web start") !== -1)
		assert.ok(text.indexOf("pnpm -F @repo/web start") < text.indexOf("pnpm app:prove --changed"))
	})

	it("gives write access to the commenting job alone", () => {
		const jobs = workflow().split(/^ {2}(?=[a-z-]+:$)/m)
		const writers = jobs.filter(job => /pull-requests: write/.test(job))
		assert.equal(writers.length, 1)
		assert.match(writers[0] ?? "", /^comment:/)
	})

	it("pins every action to a commit", () => {
		for (const [, ref] of workflow().matchAll(/uses: \S+@(\S+)/g)) {
			assert.match(ref ?? "", /^[0-9a-f]{40}$/)
		}
	})
})
