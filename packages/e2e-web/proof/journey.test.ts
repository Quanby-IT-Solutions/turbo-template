import assert from "node:assert/strict"
import { test } from "node:test"

import { featureMap } from "../feature-map.ts"
import { advancedJourneys } from "./advanced-journeys.ts"
import { coreJourneys } from "./core-journeys.ts"
import { createRecorder, initialRole, needsFreshSession } from "./journey.ts"

const feature = featureMap.find(entry => entry.id === "public-home")!
const succeed = async () => {}

void test("a complete journey records one numbered screenshot per map step", async () => {
	const files: string[] = []
	const recorder = createRecorder(feature, async file => {
		files.push(file)
	})
	await recorder.step(succeed)
	await recorder.step(succeed)
	recorder.finish()
	assert.deepEqual(files, ["01.png", "02.png"])
	assert.deepEqual(
		recorder.summary.steps.map(step => step.title),
		feature.steps
	)
	assert.equal(recorder.summary.status, "passed")
	assert.equal(recorder.summary.failedStep, null)
})

void test("failed actions capture the attempted step and propagate the original error", async () => {
	const files: string[] = []
	const recorder = createRecorder(feature, async file => {
		files.push(file)
	})
	await assert.rejects(
		recorder.step(async () => {
			throw new Error("broken")
		}),
		/broken/
	)
	assert.deepEqual(files, ["01.png"])
	assert.equal(recorder.summary.failedStep, feature.steps[0])
	assert.equal(recorder.summary.steps[0]?.status, "failed")
	assert.equal(recorder.summary.status, "failed")
})

void test("a failed capture cannot pass or hide the underlying action failure", async () => {
	for (const action of [
		succeed,
		async () => {
			throw new Error("broken")
		},
	]) {
		const recorder = createRecorder(feature, async () => {
			throw new Error("capture")
		})
		await assert.rejects(recorder.step(action), action === succeed ? /capture/ : /broken/)
		assert.equal(recorder.summary.steps[0]?.screenshot, null)
		assert.equal(recorder.summary.status, "failed")
	}
})

void test("missing and extra actions cannot pass", async () => {
	const recorder = createRecorder(feature, succeed)
	await recorder.step(succeed)
	assert.throws(recorder.finish, /Missing/)
	assert.equal(recorder.summary.failedStep, feature.steps[1])
	const extra = createRecorder(feature, succeed)
	await extra.step(succeed)
	await extra.step(succeed)
	await assert.rejects(extra.step(succeed), /Unexpected/)
	assert.equal(extra.summary.status, "failed")
})

void test("map access, administrator cache prerequisites and logout isolation", () => {
	for (const entry of featureMap) {
		const role = initialRole(entry)
		if (entry.access === "anonymous") assert.equal(role, null)
		else if (
			entry.access !== "authenticated" ||
			["cache-privacy", "restore-todos"].includes(entry.id)
		)
			assert.equal(role, "admin")
		else assert.equal(role, "userA")
		if (entry.steps.some(title => /sign out|choose logout/i.test(title)))
			assert.equal(needsFreshSession(entry.id), true)
	}
	assert.equal(needsFreshSession("dashboard"), false)
})

void test("each mapped feature has exactly one registered journey", () => {
	const registered = [...Object.keys(coreJourneys), ...Object.keys(advancedJourneys)]
	assert.deepEqual(registered.sort(), featureMap.map(entry => entry.id).sort())
})
