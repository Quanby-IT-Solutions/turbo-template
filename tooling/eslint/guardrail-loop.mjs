#!/usr/bin/env node
/**
 * The correction-to-guardrail loop, from the command line (see README.md).
 *
 *   pnpm guardrails:sample [--days 7 | --since YYYY-MM-DD]
 *     Three merged agent PRs, chosen at random, for the weekly line-by-line read.
 *   pnpm guardrails:report [--days 30 | --since YYYY-MM-DD]
 *     Guardrail issues filed and shipped in the period.
 *
 * Needs the GitHub CLI (`gh`), signed in to this repository.
 */
import { execFileSync } from "node:child_process"
import { realpathSync } from "node:fs"
import { fileURLToPath } from "node:url"

/**
 * @typedef {{ number: number, title: string, url: string, body: string | null, labels: Array<{ name: string }> }} MergedPr
 * @typedef {{ createdAt: string, closedAt: string | null, stateReason: string | null, state: string }} GuardrailIssue
 */

const AGENT_FOOTER = /Generated with \[Claude Code\]/
// Anchored to the agent's address, so a human co-author named Claude… is not counted.
const AGENT_TRAILER = /Co-Authored-By: Claude[^\n<]*<noreply@anthropic\.com>/i

/**
 * An agent PR carries the `agent` label, a Claude Code footer in its body, or
 * a Claude co-author trailer in its body or any of its commits. Bot-opened
 * PRs carry the trailer only in their commits. The metrics report should reuse
 * this definition.
 *
 * @param {MergedPr} pr
 * @param {string[]} [commitMessages]
 */
export function isAgentPr(pr, commitMessages = []) {
	if (pr.labels.some(label => label.name === "agent")) return true
	const body = pr.body ?? ""
	return (
		AGENT_FOOTER.test(body) ||
		AGENT_TRAILER.test(body) ||
		commitMessages.some(message => AGENT_TRAILER.test(message))
	)
}

/**
 * Up to `count` agent PRs, chosen uniformly at random (Fisher-Yates).
 *
 * @param {MergedPr[]} prs
 * @param {number} count
 * @param {() => number} random
 * @param {(pr: MergedPr) => boolean} [isAgent]
 */
export function pickSample(prs, count, random, isAgent = pr => isAgentPr(pr)) {
	const pool = prs.filter(isAgent)
	for (let i = pool.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1))
		const swap = pool[i]
		const other = pool[j]
		if (swap === undefined || other === undefined) continue
		pool[i] = other
		pool[j] = swap
	}
	return pool.slice(0, count)
}

/**
 * Filed: opened since `since`. Shipped: closed as completed since `since`.
 * Open: open now (reopened included), whenever it was filed.
 *
 * @param {GuardrailIssue[]} issues
 * @param {Date} since
 */
export function countGuardrails(issues, since) {
	const after = (/** @type {string | null} */ date) => date !== null && new Date(date) >= since
	return {
		filed: issues.filter(issue => after(issue.createdAt)).length,
		shipped: issues.filter(
			issue =>
				issue.state === "CLOSED" && issue.stateReason === "COMPLETED" && after(issue.closedAt)
		).length,
		open: issues.filter(issue => issue.state === "OPEN").length,
	}
}

/**
 * The start of the period: `--since YYYY-MM-DD`, `--days N`, or `defaultDays` ago.
 *
 * @param {string[]} args
 * @param {number} defaultDays
 * @param {Date} now
 */
export function parseArgs(args, defaultDays, now) {
	/** @type {Record<string, string>} */
	const options = {}
	for (let i = 0; i < args.length; i += 2) {
		const flag = args[i] ?? ""
		if (flag !== "--days" && flag !== "--since") {
			throw new Error(`Unknown option ${flag}. Use --days N or --since YYYY-MM-DD.`)
		}
		const value = args[i + 1]
		if (value === undefined || value.startsWith("--")) throw new Error(`${flag} needs a value`)
		options[flag] = value
	}
	const since = options["--since"]
	if (since !== undefined) {
		const date = new Date(`${since}T00:00:00Z`)
		// The round trip rejects dates that roll over, such as 2026-02-31.
		if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== since) {
			throw new Error("--since needs a real date as YYYY-MM-DD")
		}
		return date
	}
	const rawDays = options["--days"]
	const days = rawDays === undefined ? defaultDays : Number(rawDays)
	if (!Number.isInteger(days) || days <= 0) throw new Error("--days needs a whole number of days")
	return new Date(now.getTime() - days * 24 * 60 * 60 * 1000)
}

/** @param {string[]} args */
function gh(args) {
	return execFileSync("gh", args, { encoding: "utf8" })
}

/**
 * @param {string} text
 * @returns {unknown}
 */
const parseJson = text => JSON.parse(text)

const LIST_LIMIT = 200

/** @param {Date} date */
const day = date => date.toISOString().slice(0, 10)

/** @param {string} line */
const say = line => process.stdout.write(`${line}\n`)

/** @param {string[]} args */
function sample(args) {
	const since = parseArgs(args, 7, new Date())
	const prs = /** @type {MergedPr[]} */ (
		parseJson(
			gh([
				"pr",
				"list",
				"--state",
				"merged",
				"--base",
				"dev",
				"--search",
				`merged:>=${day(since)}`,
				"--limit",
				String(LIST_LIMIT),
				"--json",
				"number,title,url,body,labels",
			])
		)
	)
	if (prs.length === LIST_LIMIT) {
		say(`Warning: only the newest ${LIST_LIMIT} merged PRs were read; use a shorter window.`)
	}
	// Bot-opened PRs carry the co-author trailer only in their commits.
	/** @param {MergedPr} pr */
	const commitMessages = pr =>
		/** @type {string[]} */ (
			parseJson(
				gh([
					"pr",
					"view",
					String(pr.number),
					"--json",
					"commits",
					"--jq",
					'[.commits[] | .messageHeadline + "\\n" + .messageBody]',
				])
			)
		)
	const agentNumbers = new Set(
		prs.filter(pr => isAgentPr(pr) || isAgentPr(pr, commitMessages(pr))).map(pr => pr.number)
	)
	const isAgent = (/** @type {MergedPr} */ pr) => agentNumbers.has(pr.number)
	const picked = pickSample(prs, 3, Math.random, isAgent)
	say(`Agent PRs merged since ${day(since)}: ${agentNumbers.size} of ${prs.length}.`)
	if (picked.length === 0) {
		say("No agent PRs to read this week.")
		return
	}
	say("Read these line by line; file findings as guardrail issues or cleanup:")
	for (const pr of picked) say(`- #${pr.number} ${pr.title}\n  ${pr.url}`)
}

/** @param {string[]} args */
function report(args) {
	const since = parseArgs(args, 30, new Date())
	const issues = /** @type {GuardrailIssue[]} */ (
		parseJson(
			gh([
				"issue",
				"list",
				"--label",
				"guardrail",
				"--state",
				"all",
				"--limit",
				"1000",
				"--json",
				"createdAt,closedAt,stateReason,state",
			])
		)
	)
	const { filed, shipped, open } = countGuardrails(issues, since)
	say(`Guardrail issues since ${day(since)}: ${filed} filed, ${shipped} shipped.`)
	say(`Still open (any age): ${open}.`)
}

// Run as a script (not imported by the tests). realpath so a symlinked path still matches.
const invokedPath = process.argv[1]
if (invokedPath && realpathSync(invokedPath) === realpathSync(fileURLToPath(import.meta.url))) {
	const [command, ...args] = process.argv.slice(2)
	try {
		if (command === "sample") sample(args)
		else if (command === "report") report(args)
		else {
			process.stderr.write(
				"Usage: guardrail-loop.mjs sample|report [--days N | --since YYYY-MM-DD]\n"
			)
			process.exitCode = 1
		}
	} catch (error) {
		process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
		process.exitCode = 1
	}
}
