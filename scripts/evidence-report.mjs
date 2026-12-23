#!/usr/bin/env node
/**
 * The machine-made proof on a pull request (`.github/workflows/evidence.yml`).
 *
 *   node scripts/evidence-report.mjs collect   # in the job that ran the suites
 *   node scripts/evidence-report.mjs publish   # in the job that may comment
 *
 * `publish` needs the GitHub CLI and `GH_REPO`, `PR_NUMBER`, `RUN_URL`.
 */
import { execFileSync } from "node:child_process"
import {
	appendFileSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	realpathSync,
	writeFileSync,
} from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

/**
 * @typedef {{ id: string, status: string, failedStep: string | null, retried?: boolean }} Proof
 * @typedef {{ ok: boolean, total: number, passed: number, failed: number, failures: string[] }} Access
 * @typedef {{ web: { ran: boolean, features: Proof[] } | null, access: { ran: boolean, passed: boolean, summary: Access | null } | null, featureMap: string }} Evidence
 */

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const PROOF_DIR = join(root, ".artifacts/proof")
const EVIDENCE_FILE = join(root, ".artifacts/evidence/evidence.json")
const ACCESS_FILE = join(root, ".artifacts/evidence/access.json")

const START = "<!-- evidence:start -->"
const END = "<!-- evidence:end -->"
/** Marks the one comment this job keeps up to date. */
const COMMENT = "<!-- evidence-comment -->"

const readJson = (/** @type {string} */ file) =>
	/** @type {unknown} */ (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null)

/**
 * One result per feature, from `<dir>/<feature-id>/run-x/summary.json`.
 *
 * @param {string} dir
 * @returns {Proof[]}
 */
export function collectProofs(dir) {
	if (!existsSync(dir)) return []
	const found = readdirSync(dir, { withFileTypes: true })
		.filter(entry => entry.isDirectory())
		.flatMap(({ name }) => {
			const run = readdirSync(join(dir, name)).sort().at(-1)
			const summary = /** @type {Proof & { featureId: string, attempt?: number } | null} */ (
				run ? readJson(join(dir, name, run, "summary.json")) : null
			)
			if (!summary) return []
			const { featureId, status, failedStep, attempt } = summary
			return [{ id: featureId, status, failedStep, ...(attempt ? { retried: true } : {}) }]
		})
	// What app:prove set out to prove. A run that was killed leaves some without a result.
	const selected = /** @type {string[] | null} */ (readJson(join(dir, "selected.json"))) ?? []
	const missing = selected
		.filter(id => !found.some(proof => proof.id === id))
		.map(id => ({ id, status: "not proved", failedStep: null }))
	return [...found, ...missing].sort((a, b) => a.id.localeCompare(b.id))
}

/**
 * @param {unknown} report Jest's `--json` output
 * @returns {Access | null} null when nothing ran, which is never a pass
 */
export function summarizeAccess(report) {
	const jest =
		/** @type {{ success?: boolean, numTotalTests?: number, numPassedTests?: number, numFailedTests?: number, testResults?: Array<{ assertionResults: Array<{ status: string, fullName: string }> }> } | null} */ (
			report
		)
	if (!jest?.numTotalTests) return null
	return {
		// Also false for a broken hook or suite, which fails no individual test.
		ok: jest.success === true,
		total: jest.numTotalTests,
		passed: jest.numPassedTests ?? 0,
		failed: jest.numFailedTests ?? 0,
		failures: (jest.testResults ?? []).flatMap(file =>
			file.assertionResults
				.filter(result => result.status === "failed")
				.map(result => result.fullName)
		),
	}
}

/** A code span, so a name cannot add markup or notify anyone. */
const code = (/** @type {string} */ text) => `\`${text.replace(/[`|\r\n]/g, " ")}\``

/**
 * @param {Evidence} evidence
 * @param {{ run: string, proof?: string, sha?: string }} links
 */
export function renderEvidence(evidence, links) {
	// The result files are written by the pull request's code, so nothing in them
	// reaches the text unquoted or unchecked.
	const commit = links.sha ? ` for commit ${code(links.sha.slice(0, 7))}` : ""
	const lines = [`From [this CI run](${links.run})${commit}.`]
	if (evidence.featureMap === "failed") {
		lines.push(
			"",
			"**Feature map: failed.** A page route or spec has no entry. Add it in `packages/e2e-web/feature-map.ts`."
		)
	}
	const { web, access } = evidence
	if (web) {
		lines.push("", "### Web proof", "")
		if (!web.ran) lines.push("The proof run did not finish. See the run log.", "")
		else if (web.features.length === 0) lines.push("No mapped feature changed.")
		if (web.features.length) {
			lines.push("| Feature | Result | Failed step |", "|---|---|---|")
			for (const f of web.features) {
				const passed = f.retried ? "passed on retry" : "passed"
				const failed = f.status === "not proved" ? "not proved" : "failed"
				const status = f.status === "passed" ? passed : failed
				lines.push(`| ${code(f.id)} | ${status} | ${f.failedStep ? code(f.failedStep) : ""} |`)
			}
		}
		if (links.proof) lines.push("", `[Screenshots, traces and videos](${links.proof})`)
	}
	if (access) {
		lines.push("", "### Access suite", "")
		const summary = access.summary
		if (!summary) lines.push("The access suite did not finish. See the run log.")
		else {
			if (!access.passed || !summary.ok) lines.push("**Failed.**")
			const count = (/** @type {number} */ value) => Number(value) || 0
			lines.push(
				`${count(summary.passed)} passed, ${count(summary.failed)} failed, of ${count(summary.total)}.`
			)
			for (const name of summary.failures.slice(0, 20)) lines.push(`- ${code(name)}`)
		}
	}
	return lines.join("\n")
}

/**
 * The description with the Evidence section filled, adding it when absent.
 *
 * @param {string} body
 * @param {string} evidence
 */
export function updateBody(body, evidence) {
	const block = `${START}\n${evidence}\n${END}`
	const from = body.indexOf(START)
	const to = body.indexOf(END, from)
	// Sliced, not `replace`d: `$&` in the evidence must stay literal.
	if (from !== -1 && to > from) return body.slice(0, from) + block + body.slice(to + END.length)
	const before = body.trimEnd()
	return `${before}${before ? "\n\n" : ""}## Evidence\n\n${block}\n`
}

function collect() {
	const { WEB_TOUCHED, API_TOUCHED, PROOF_OUTCOME, ACCESS_OUTCOME, FEATURE_MAP_OUTCOME } =
		process.env
	const finished = (/** @type {string | undefined} */ outcome) =>
		outcome === "success" || outcome === "failure"
	const features = collectProofs(PROOF_DIR)
	const summary = summarizeAccess(readJson(ACCESS_FILE))
	/** @type {Evidence} */
	const evidence = {
		web:
			WEB_TOUCHED === "true"
				? // A failed step with no results means the run broke before proving anything.
					{
						ran: PROOF_OUTCOME === "success" || (finished(PROOF_OUTCOME) && features.length > 0),
						features,
					}
				: null,
		access:
			API_TOUCHED === "true"
				? { ran: finished(ACCESS_OUTCOME), passed: ACCESS_OUTCOME === "success", summary }
				: null,
		featureMap:
			FEATURE_MAP_OUTCOME === "success"
				? "passed"
				: FEATURE_MAP_OUTCOME === "failure"
					? "failed"
					: "skipped",
	}
	mkdirSync(dirname(EVIDENCE_FILE), { recursive: true })
	writeFileSync(EVIDENCE_FILE, JSON.stringify(evidence, null, "\t"))
	// A fork's token cannot comment, so the run's own page carries the result.
	const { GITHUB_STEP_SUMMARY, RUN_URL, HEAD_SHA } = process.env
	if (GITHUB_STEP_SUMMARY && RUN_URL) {
		appendFileSync(
			GITHUB_STEP_SUMMARY,
			`${renderEvidence(evidence, { run: RUN_URL, sha: HEAD_SHA })}\n`
		)
	}
}

/** @param {string[]} args */
const gh = args => execFileSync("gh", args, { encoding: "utf8" })

function publish() {
	const { GH_REPO, PR_NUMBER, RUN_URL, PROOF_URL, HEAD_SHA, NOTHING_TO_PROVE } = process.env
	if (!GH_REPO || !PR_NUMBER || !RUN_URL) throw new Error("Set GH_REPO, PR_NUMBER and RUN_URL")
	const evidence = /** @type {Evidence | null} */ (readJson(EVIDENCE_FILE))
	const nothing = NOTHING_TO_PROVE === "true"
	if (!evidence && !nothing) throw new Error("No evidence was collected")
	const links = { run: RUN_URL, proof: PROOF_URL || undefined, sha: HEAD_SHA }
	const text = evidence
		? renderEvidence(evidence, links)
		: `${renderEvidence({ web: null, access: null, featureMap: "passed" }, links)}\n\nNothing here needs proof: no web app or API change.`
	mkdirSync(dirname(EVIDENCE_FILE), { recursive: true })
	const file = join(dirname(EVIDENCE_FILE), "text.md")
	const send = (
		/** @type {string} */ method,
		/** @type {string} */ path,
		/** @type {string} */ body
	) => {
		writeFileSync(file, body)
		gh(["api", "-X", method, path, "-F", `body=@${file}`])
	}

	const comment = `${COMMENT}\n## Evidence\n\n${text}`
	const existing = gh([
		"api",
		"--paginate",
		`repos/${GH_REPO}/issues/${PR_NUMBER}/comments`,
		"--jq",
		`.[] | select(.user.login == "github-actions[bot]" and (.body | startswith("${COMMENT}"))) | .id`,
	]).split("\n")[0]
	// Only results that already exist can be stale.
	if (nothing && !existing) return
	if (existing) send("PATCH", `repos/${GH_REPO}/issues/comments/${existing}`, comment)
	else send("POST", `repos/${GH_REPO}/issues/${PR_NUMBER}/comments`, comment)

	const body = gh(["api", `repos/${GH_REPO}/pulls/${PR_NUMBER}`, "--jq", '.body // ""'])
	send("PATCH", `repos/${GH_REPO}/pulls/${PR_NUMBER}`, updateBody(body.trimEnd(), text))
}

const invoked = process.argv[1]
if (invoked && realpathSync(invoked) === realpathSync(fileURLToPath(import.meta.url))) {
	const command = { collect, publish }[process.argv[2] ?? ""]
	if (!command) throw new Error("Usage: evidence-report.mjs collect | publish")
	command()
}
