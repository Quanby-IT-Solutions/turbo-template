import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import * as path from "node:path"
import { after, describe, it } from "node:test"

import { findProjectRoot } from "./project-root.mjs"
import { loadTestAllowlist } from "./type-safety.mjs"

const temp = realpathSync(mkdtempSync(path.join(tmpdir(), "project-root-")))
after(() => rmSync(temp, { recursive: true, force: true }))

const nested = path.join(temp, "apps/web/features")
mkdirSync(nested, { recursive: true })
writeFileSync(path.join(temp, "pnpm-workspace.yaml"), "packages: []\n")

void describe("findProjectRoot", () => {
	void it("is the nearest folder with a pnpm-workspace.yaml, not where the preset lives", () => {
		assert.equal(findProjectRoot(nested), temp)
		assert.equal(findProjectRoot(temp), temp)
	})

	void it("is the starting folder in a project without a workspace file", () => {
		const alone = realpathSync(mkdtempSync(path.join(tmpdir(), "no-workspace-")))
		try {
			assert.equal(findProjectRoot(alone), alone)
		} finally {
			rmSync(alone, { recursive: true, force: true })
		}
	})
})

void describe("the project's type-safety allowlist", () => {
	void it("is empty for a project without one", () => {
		assert.deepEqual(loadTestAllowlist(temp), {})
	})

	void it("is read from the project root", () => {
		const entry = { file: "a.test.ts", rules: ["no-unsafe-return"], reason: "mock" }
		writeFileSync(
			path.join(temp, "type-safety-allowlist.json"),
			JSON.stringify({ "apps/web": [entry] })
		)
		assert.deepEqual(loadTestAllowlist(temp), { "apps/web": [entry] })
	})
})
