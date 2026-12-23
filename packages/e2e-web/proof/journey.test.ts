import assert from "node:assert/strict"
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { test } from "node:test"

import { featureMap } from "../feature-map.ts"
import { advancedJourneys } from "./advanced-journeys.ts"
import { coreJourneys } from "./core-journeys.ts"
import {
	captureSettled,
	createRecorder,
	establishSession,
	initialRole,
	keepEarlierAttempt,
} from "./journey.ts"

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

void test("anonymous, member and permission-gated journeys start with the mapped access", () => {
	assert.equal(initialRole(feature), null)
	assert.equal(initialRole(featureMap.find(entry => entry.id === "dashboard")!), "userA")
	assert.equal(initialRole(featureMap.find(entry => entry.id === "user-management")!), "admin")
})

async function sessionEvents(id: string, session: { user: { email: string } } | null) {
	const events: string[] = []
	await establishSession(id, "member@example.test", {
		readStored: async () => {
			events.push("read")
			return { session, cookies: ["stored-cookie"] }
		},
		install: async cookies => {
			events.push(...cookies)
		},
		signIn: async () => {
			events.push("sign in")
		},
	})
	return events
}

void test("a validated stored identity supplies cookies without signing in", async () => {
	assert.deepEqual(await sessionEvents("dashboard", { user: { email: "member@example.test" } }), [
		"read",
		"stored-cookie",
	])
})

void test("expired and wrong-account sessions sign in without installing stored cookies", async () => {
	for (const session of [null, { user: { email: "someone-else@example.test" } }]) {
		assert.deepEqual(await sessionEvents("dashboard", session), ["read", "sign in"])
	}
})

void test("logout journeys never read or install even a valid shared session", async () => {
	for (const id of ["sign-out", "personal-cache", "clear-cache-on-logout"]) {
		assert.deepEqual(await sessionEvents(id, { user: { email: "member@example.test" } }), [
			"sign in",
		])
	}
})

void test("each mapped feature has exactly one registered journey", () => {
	const registered = [...Object.keys(coreJourneys), ...Object.keys(advancedJourneys)]
	assert.deepEqual(registered.sort(), featureMap.map(entry => entry.id).sort())
})

void test("takes the screenshot again when the page navigates during it", async () => {
	const calls: string[] = []
	await captureSettled({
		waitForLoadState: () => Promise.resolve(void calls.push("load")),
		screenshot: () => {
			calls.push("shot")
			return calls.length < 4
				? Promise.reject(new Error("page.screenshot: Execution context was destroyed"))
				: Promise.resolve()
		},
	})
	assert.deepEqual(calls, ["load", "shot", "load", "shot"])
})

void test("does not retry any other screenshot failure, or retry for ever", async () => {
	const failing = (message: string) => {
		let shots = 0
		const page = {
			waitForLoadState: () => Promise.resolve(),
			screenshot: () => {
				shots++
				return Promise.reject(new Error(message))
			},
		}
		return async () => {
			await assert.rejects(captureSettled(page), { message })
			return shots
		}
	}
	assert.equal(await failing("disk full")(), 1)
	assert.equal(await failing("Execution context was destroyed")(), 5)
})

void test("a retry keeps the failed try's files beside its own", async () => {
	const output = await mkdtemp(path.join(tmpdir(), "attempt-"))
	try {
		await keepEarlierAttempt(output, 0)
		assert.deepEqual(await readdir(output), [])
		await mkdir(path.join(output, ".playwright"))
		for (const file of ["summary.json", "trace.zip"])
			await writeFile(path.join(output, file), "first")
		await keepEarlierAttempt(output, 1)
		await writeFile(path.join(output, "summary.json"), "second")
		await keepEarlierAttempt(output, 2)
		assert.deepEqual((await readdir(output)).sort(), [".playwright", "attempt-0", "attempt-1"])
		assert.deepEqual((await readdir(path.join(output, "attempt-0"))).sort(), [
			"summary.json",
			"trace.zip",
		])
	} finally {
		await rm(output, { recursive: true, force: true })
	}
})
