import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { countGuardrails, isAgentPr, parseArgs, pickSample } from "./guardrail-loop.mjs"

/** @param {Partial<import("./guardrail-loop.mjs").MergedPr>} pr */
const pr = pr => ({ number: 1, title: "t", url: "u", body: "", labels: [], ...pr })

void describe("isAgentPr", () => {
	void it("counts the agent label", () => {
		assert.equal(isAgentPr(pr({ labels: [{ name: "agent" }] })), true)
	})

	void it("counts a Claude Code footer or co-author trailer", () => {
		assert.equal(
			isAgentPr(pr({ body: "…\n🤖 Generated with [Claude Code](https://claude.com)" })),
			true
		)
		assert.equal(
			isAgentPr(pr({ body: "Co-Authored-By: Claude Opus <noreply@anthropic.com>" })),
			true
		)
	})

	void it("counts a Claude co-author trailer in the PR's commits", () => {
		const trailer = "Fix the thing\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
		assert.equal(isAgentPr(pr({ body: "Closes #12" }), [trailer]), true)
	})

	void it("does not count a human co-author whose name starts with Claude", () => {
		assert.equal(
			isAgentPr(pr({ body: "Co-Authored-By: Claude Dupont <claude@example.com>" }), [
				"Co-Authored-By: Claudia Reyes <claudia@example.com>",
			]),
			false
		)
	})

	void it("leaves other PRs out", () => {
		assert.equal(isAgentPr(pr({ body: "Bump vite", labels: [{ name: "dependencies" }] })), false)
		assert.equal(isAgentPr(pr({ body: null })), false)
	})
})

void describe("pickSample", () => {
	const prs = [1, 2, 3, 4, 5].map(number =>
		pr({ number, labels: number === 5 ? [] : [{ name: "agent" }] })
	)

	void it("picks at most three, only agent PRs, without repeats", () => {
		const picked = pickSample(prs, 3, () => 0.5)
		assert.equal(picked.length, 3)
		assert.equal(new Set(picked.map(p => p.number)).size, 3)
		assert.ok(picked.every(p => p.number !== 5))
	})

	void it("is random: different draws give different samples", () => {
		const first = pickSample(prs, 3, () => 0).map(p => p.number)
		const second = pickSample(prs, 3, () => 0.99).map(p => p.number)
		assert.notDeepEqual(first, second)
	})

	void it("returns what there is when fewer than three agent PRs merged", () => {
		assert.equal(pickSample(prs.slice(0, 2), 3, Math.random).length, 2)
		assert.deepEqual(pickSample([], 3, Math.random), [])
	})

	void it("does not change the list it is given", () => {
		const copy = prs.map(p => p.number)
		pickSample(prs, 3, Math.random)
		assert.deepEqual(
			prs.map(p => p.number),
			copy
		)
	})
})

void describe("countGuardrails", () => {
	const since = new Date("2026-12-01T00:00:00Z")
	const issues = [
		{
			createdAt: "2026-12-02T00:00:00Z",
			closedAt: "2026-12-10T00:00:00Z",
			stateReason: "COMPLETED",
			state: "CLOSED",
		},
		{ createdAt: "2026-12-03T00:00:00Z", closedAt: null, stateReason: null, state: "OPEN" },
		{
			createdAt: "2026-12-04T00:00:00Z",
			closedAt: "2026-12-05T00:00:00Z",
			stateReason: "NOT_PLANNED",
			state: "CLOSED",
		},
		{
			createdAt: "2026-11-01T00:00:00Z",
			closedAt: "2026-12-06T00:00:00Z",
			stateReason: "COMPLETED",
			state: "CLOSED",
		},
		{
			createdAt: "2026-10-01T00:00:00Z",
			closedAt: "2026-10-05T00:00:00Z",
			stateReason: "COMPLETED",
			state: "CLOSED",
		},
	]

	void it("counts filed since the date, shipped (closed as completed) since the date, and open", () => {
		assert.deepEqual(countGuardrails(issues, since), { filed: 3, shipped: 2, open: 1 })
	})

	void it("counts a reopened issue as open, whatever closedAt says", () => {
		const reopened = {
			createdAt: "2026-12-02T00:00:00Z",
			closedAt: "2026-12-03T00:00:00Z",
			stateReason: "REOPENED",
			state: "OPEN",
		}
		assert.equal(countGuardrails([reopened], since).open, 1)
		assert.equal(countGuardrails([reopened], since).shipped, 0)
	})

	void it("reports zeros when there are none", () => {
		assert.deepEqual(countGuardrails([], since), { filed: 0, shipped: 0, open: 0 })
	})
})

void describe("parseArgs", () => {
	const now = new Date("2026-12-19T12:00:00Z")

	void it("reads --days", () => {
		assert.equal(parseArgs(["--days", "30"], 7, now).toISOString().slice(0, 10), "2026-11-19")
	})

	void it("reads --since", () => {
		assert.equal(
			parseArgs(["--since", "2026-12-01"], 7, now).toISOString().slice(0, 10),
			"2026-12-01"
		)
	})

	void it("defaults when no option is given", () => {
		assert.equal(parseArgs([], 7, now).toISOString().slice(0, 10), "2026-12-12")
	})

	void it("rejects a value that is not a date or a day count", () => {
		assert.throws(() => parseArgs(["--days", "soon"], 7, now), /--days/)
		assert.throws(() => parseArgs(["--since", "last week"], 7, now), /--since/)
		assert.throws(() => parseArgs(["--since", "2026-02-31"], 7, now), /--since/)
		assert.throws(() => parseArgs(["--since", "2026-13-01"], 7, now), /--since/)
		assert.throws(() => parseArgs(["--days"], 7, now), /--days/)
		assert.throws(() => parseArgs(["--days", "0"], 7, now), /--days/)
	})

	void it("rejects an option it does not know, rather than ignoring it", () => {
		assert.throws(() => parseArgs(["--day", "30"], 7, now), /--day/)
	})
})
