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
import { pathToFileURL } from "node:url"

/**
 * @typedef {{ number: number, title: string, url: string, body: string | null, labels: Array<{ name: string }> }} MergedPr
 * @typedef {{ createdAt: string, closedAt: string | null, stateReason: string | null }} GuardrailIssue
 */

const AGENT_TRAILER = /Generated with \[Claude Code\]|Co-Authored-By: Claude/i

/**
 * An agent PR carries the `agent` label or a Claude Code footer or co-author
 * trailer. The metrics report counts agent PRs the same way.
 *
 * @param {MergedPr} pr
 */
export function isAgentPr(pr) {
	return pr.labels.some(label => label.name === "agent") || AGENT_TRAILER.test(pr.body ?? "")
}

/**
 * Up to `count` agent PRs, chosen uniformly at random (Fisher-Yates).
 *
 * @param {MergedPr[]} prs
 * @param {number} count
 * @param {() => number} random
 */
export function pickSample(prs, count, random) {
	const pool = prs.filter(isAgentPr)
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
 * Open: not closed yet, whenever it was filed.
 *
 * @param {GuardrailIssue[]} issues
 * @param {Date} since
 */
export function countGuardrails(issues, since) {
	const after = (/** @type {string | null} */ date) => date !== null && new Date(date) >= since
	return {
		filed: issues.filter(issue => after(issue.createdAt)).length,
		shipped: issues.filter(issue => issue.stateReason === "COMPLETED" && after(issue.closedAt))
			.length,
		open: issues.filter(issue => issue.closedAt === null).length,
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
	const value = (/** @type {string} */ flag) => {
		const index = args.indexOf(flag)
		return index === -1 ? undefined : args[index + 1]
	}
	const since = value("--since")
	if (since !== undefined) {
		if (!/^\d{4}-\d{2}-\d{2}$/.test(since)) throw new Error("--since needs a date as YYYY-MM-DD")
		return new Date(`${since}T00:00:00Z`)
	}
	const rawDays = value("--days")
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
				"200",
				"--json",
				"number,title,url,body,labels",
			])
		)
	)
	const picked = pickSample(prs, 3, Math.random)
	say(`Agent PRs merged since ${day(since)}: ${prs.filter(isAgentPr).length} of ${prs.length}.`)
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
				"createdAt,closedAt,stateReason",
			])
		)
	)
	const { filed, shipped, open } = countGuardrails(issues, since)
	say(`Guardrail issues since ${day(since)}: ${filed} filed, ${shipped} shipped.`)
	say(`Still open (any age): ${open}.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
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
