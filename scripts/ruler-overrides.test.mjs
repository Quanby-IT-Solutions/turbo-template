import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

test("agent instructions and skill index point to the vendored command overrides", () => {
	const rulesDir = new URL("../.ruler/", import.meta.url)
	const instructions = readFileSync(new URL("AGENTS.md", rulesDir), "utf8")
	const index = readFileSync(new URL("skills/README.md", rulesDir), "utf8")
	assert.match(instructions, /\]\(\.ruler\/OVERRIDES\.md\)/)
	assert.match(index, /`\.ruler\/OVERRIDES\.md`/)
	const overrides = readFileSync(new URL("OVERRIDES.md", rulesDir), "utf8")
	assert.match(overrides, /\| `npm\b.*\| `pnpm\b/)
	assert.match(overrides, /\| `npx\b.*\| `pnpm dlx\b/)
})
