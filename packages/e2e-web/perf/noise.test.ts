import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { calibrate, confirm, normalise, speedFactor } from "./noise.ts"

void describe("runner speed", () => {
	void it("is this run's calibration over the baseline's", () => {
		assert.equal(speedFactor(120, 100), 1.2)
		assert.equal(speedFactor(50, 100), 0.5)
	})

	void it("is limited, so a broken calibration cannot hide a regression", () => {
		assert.equal(speedFactor(900, 100), 2)
		assert.equal(speedFactor(1, 100), 0.5)
	})

	void it("is 1 without a stored calibration", () => {
		assert.equal(speedFactor(120, undefined), 1)
	})

	void it("scales CPU-bound timings only", () => {
		assert.deepEqual(normalise({ a: { tbt: 300, p50: 6, p95: 9, lcp: 300, cls: 0.1 } }, 1.5), {
			a: { tbt: 200, p50: 4, p95: 6, lcp: 300, cls: 0.1 },
		})
	})

	void it("measures a positive time", () => {
		assert.ok(calibrate() > 0)
	})
})

void describe("confirming a failure", () => {
	const row = (metric: string, status: "ok" | "warn" | "fail" | "missing") => ({
		name: "a",
		metric,
		baseline: 1,
		current: 2,
		status,
	})

	void it("fails only what failed twice", () => {
		const first = [row("p50", "fail"), row("p95", "fail"), row("tbt", "ok")]
		const second = [row("p50", "fail"), row("p95", "ok"), row("tbt", "fail")]
		assert.deepEqual(
			confirm(first, second).map(r => r.status),
			["fail", "warn", "warn"]
		)
	})

	void it("keeps a missing measurement", () => {
		assert.equal(confirm([row("p50", "missing")], [row("p50", "missing")])[0]?.status, "missing")
	})
})
