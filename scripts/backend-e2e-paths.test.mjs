import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

test("contract-only changes select the backend e2e job", () => {
	const workflow = readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8")
	const filter = workflow.match(/^ {12}backend:\n((?: {14}- [^\n]+\n)+)/m)?.[1] ?? ""
	assert.match(
		filter,
		/'packages\/contracts\/\*\*'/,
		"Include contract changes in the backend filter"
	)
	const job = workflow.match(/^ {2}backend-e2e:\n([\s\S]*?)(?=^ {2}[\w-]+:\n)/m)?.[1] ?? ""
	assert.match(job, /if:.*needs\.changes\.outputs\.backend == 'true'/)
})
