import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

test("agent instructions link to the vendored skill command overrides", () => {
	const instructions = readFileSync(new URL("../.ruler/AGENTS.md", import.meta.url), "utf8")
	const link = instructions.match(/\]\((\.ruler\/OVERRIDES\.md)\)/)
	assert.ok(link, "Link the vendored skill overrides from .ruler/AGENTS.md")
	const overrides = readFileSync(new URL(`../${link[1]}`, import.meta.url), "utf8")
	assert.match(overrides, /`npm run <script>`[^\n]*`pnpm <script>`/)
	assert.match(overrides, /`npx <tool>`[^\n]*`pnpm dlx <tool>`/)
})
