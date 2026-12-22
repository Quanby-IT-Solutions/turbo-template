import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { it } from "node:test"

import type { FeatureMapEntry } from "../feature-map.ts"
import { changedEntries, changedFiles, parseProofArgs } from "./selection.ts"

const entries: FeatureMapEntry[] = [
	{
		id: "login",
		name: "Login",
		routes: ["/login"],
		steps: ["Open Login"],
		spec: "tests/auth.spec.ts",
		access: "anonymous",
		critical: true,
	},
	{
		id: "dashboard",
		name: "Dashboard",
		routes: ["/dashboard"],
		steps: ["Open Dashboard"],
		spec: "tests/authenticated.spec.ts",
		access: "authenticated",
		critical: false,
	},
	{
		id: "reference",
		name: "API reference",
		routes: ["/api/v1/docs"],
		steps: ["Open API reference"],
		spec: "tests/api-docs.spec.ts",
		access: "anonymous",
		critical: false,
	},
]

void it("parses the feature and flags, or selects changed mode", () => {
	assert.deepEqual(parseProofArgs(["login", "--start", "--video"]), {
		featureId: "login",
		changed: false,
		start: true,
		video: true,
		help: false,
	})
	assert.equal(parseProofArgs(["--changed"]).changed, true)
	assert.equal(parseProofArgs(["--help"]).help, true)
})

void it("rejects ambiguous, invalid and missing selections", () => {
	for (const args of [
		[],
		["login", "dashboard"],
		["login", "--changed"],
		["../login"],
		["--no-such-flag"],
	]) {
		assert.throws(() => parseProofArgs(args), /feature|arg|option/i)
	}
})

void it("selects routes, owning feature files, specs and shared web code", () => {
	const ids = (...files: string[]) => changedEntries(entries, files).map(entry => entry.id)
	assert.deepEqual(ids("apps/web/app/(auth)/login/page.tsx"), ["login"])
	assert.deepEqual(ids("apps/web/features/dashboard/components/dashboard-overview.tsx"), [
		"dashboard",
	])
	assert.deepEqual(ids("packages/e2e-web/tests/auth.spec.ts"), ["login"])
	assert.deepEqual(ids("apps/web/features/auth/login/components/login-form.tsx"), ["login"])
	assert.deepEqual(ids("apps/web/core/components/ui/button.tsx"), ["login", "dashboard"])
	assert.deepEqual(ids("apps/web/features/pwa/components/serwist-provider.tsx"), [
		"login",
		"dashboard",
	])
	assert.deepEqual(ids("apps/web/features/pwa/components/network-status-indicator.tsx"), [
		"login",
		"dashboard",
	])
	assert.deepEqual(ids("apps/web/features/pwa/lib/use-online-status.ts"), ["login", "dashboard"])
	for (const file of [
		"packages/e2e-web/proof/core-journeys.ts",
		"packages/e2e-web/service-worker.ts",
		"packages/e2e-web/e2e-env.ts",
	]) {
		assert.deepEqual(ids(file), ["login", "dashboard", "reference"])
	}
	assert.deepEqual(ids("apps/backend/src/config/docs-page.ts"), ["reference"])
	assert.deepEqual(ids("docs/UPGRADES.md"), [])
})

void it("reads committed, staged, unstaged and untracked changes relative to dev", () => {
	const directory = mkdtempSync(join(tmpdir(), "proof-selection-"))
	const env = { ...process.env }
	for (const key of execFileSync("git", ["rev-parse", "--local-env-vars"], { encoding: "utf8" })
		.trim()
		.split(/\s+/))
		delete env[key]
	const git = (...args: string[]) =>
		execFileSync(
			"git",
			[
				"-c",
				"user.name=Proof fixture",
				"-c",
				"user.email=proof@example.test",
				"-c",
				"commit.gpgsign=false",
				...args,
			],
			{ cwd: directory, env }
		)
	const write = (file: string, value: string) => writeFileSync(join(directory, file), value)
	try {
		git("init", "--quiet", "-b", "dev")
		write("unstaged.txt", "before")
		git("add", "--", "unstaged.txt")
		git("commit", "--quiet", "-m", "baseline")
		git("checkout", "--quiet", "-b", "feature")
		write("committed.txt", "feature")
		git("add", "--", "committed.txt")
		git("commit", "--quiet", "-m", "feature")
		write("staged.txt", "staged")
		git("add", "--", "staged.txt")
		write("unstaged.txt", "after")
		write("untracked.txt", "untracked")
		assert.deepEqual(changedFiles(directory, env).sort(), [
			"committed.txt",
			"staged.txt",
			"unstaged.txt",
			"untracked.txt",
		])
	} finally {
		rmSync(directory, { recursive: true, force: true })
	}
})
