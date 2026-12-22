import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

test("contract-only changes select the backend e2e job", () => {
	const workflow = readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8")
	const changes = workflow.match(/^ {2}changes:\n([\s\S]*?)(?=^ {2}[\w-]+:\n)/m)?.[1] ?? ""
	assert.match(changes, /^ {6}backend: \$\{\{ steps\.filter\.outputs\.backend \}\}$/m)
	assert.match(changes, /^ {8}id: filter\n(?: {8}#[^\n]*\n)* {8}uses: dorny\/paths-filter@/m)
	const filter = changes.match(/^ {12}backend:\n((?: {14}- [^\n]+\n)+)/m)?.[1] ?? ""
	assert.match(
		filter,
		/'packages\/contracts\/\*\*'/,
		"Include contract changes in the backend filter"
	)
	const job = workflow.match(/^ {2}backend-e2e:\n([\s\S]*?)(?=^ {2}[\w-]+:\n)/m)?.[1] ?? ""
	assert.match(job, /^ {4}needs: changes$/m)
	const condition = job
		.match(/^ {4}if: (.+)$/m)?.[1]
		.trim()
		.replaceAll(/\s+/g, " ")
	assert.equal(
		condition,
		"${{ (needs.changes.outputs.backend == 'true' || needs.changes.outputs.deps == 'true' || github.event_name == 'workflow_dispatch') && inputs.skip-e2e != true }}"
	)
})
