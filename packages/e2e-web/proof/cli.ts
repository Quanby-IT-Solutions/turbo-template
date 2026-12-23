import { spawn } from "node:child_process"
import { mkdir, mkdtemp, writeFile } from "node:fs/promises"
import path from "node:path"

import { featureMap } from "../feature-map.ts"
import { e2eLog, e2eWarn } from "../log.ts"
import { changedEntries, changedFiles, parseProofArgs, splitRunnable } from "./selection.ts"

const workspace = path.join(import.meta.dirname, "..")
const root = path.join(workspace, "../..")
const usage =
	"Usage: pnpm app:prove <feature-id> | --changed | --all, each with optional [--start] [--video]"
const authUrl = process.env.E2E_AUTH_API_URL ?? "http://localhost:3000/api/v1/auth/"
const webUrl = process.env.BASE_URL ?? "http://localhost:3001"

function pnpm(args: string[], cwd: string, env: NodeJS.ProcessEnv): Promise<number> {
	return new Promise((resolve, reject) => {
		const child = spawn("pnpm", args, {
			cwd,
			env,
			stdio: "inherit",
			shell: process.platform === "win32",
		})
		child.once("error", reject)
		child.once("close", code => resolve(code ?? 1))
	})
}

function localPort(value: string): string {
	const url = new URL(value)
	if (
		url.protocol !== "http:" ||
		!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
		!url.port
	) {
		throw new Error(
			"--start needs local HTTP URLs with explicit ports. Set BASE_URL and E2E_AUTH_API_URL."
		)
	}
	return url.port
}

async function main(): Promise<number> {
	const options = parseProofArgs(process.argv.slice(2))
	if (options.help) {
		e2eLog(usage)
		e2eLog(`Features: ${featureMap.map(entry => entry.id).join(", ")}`)
		return 0
	}
	const { entries, skipped } = options.all
		? splitRunnable(featureMap, process.env)
		: {
				entries: options.changed
					? changedEntries(featureMap, changedFiles(root))
					: featureMap.filter(entry => entry.id === options.featureId),
				skipped: [],
			}
	if (entries.length === 0) {
		if (!options.changed) throw new Error(`Unknown feature ${options.featureId ?? ""}. ${usage}`)
		e2eLog("No mapped features changed relative to dev.")
		return 0
	}
	e2eLog(`Proving ${entries.map(entry => entry.id).join(", ")}`)

	const startEnv = options.start
		? { APP_PROVE_WEB_PORT: localPort(webUrl), APP_PROVE_API_PORT: localPort(authUrl) }
		: {}
	if (options.start) {
		const status = await pnpm(
			["exec", "turbo", "run", "build", "--filter=@repo/backend", "--filter=@repo/web^..."],
			root,
			process.env
		)
		if (status !== 0) return status
	}

	process.umask(0o077)
	// Written first, so a run that is cut off still says what it left unproved.
	const proofs = path.join(root, ".artifacts/proof")
	await mkdir(proofs, { recursive: true, mode: 0o700 })
	await writeFile(
		path.join(proofs, "selected.json"),
		JSON.stringify(entries.map(entry => entry.id))
	)
	await writeFile(path.join(proofs, "skipped.json"), JSON.stringify(skipped.map(entry => entry.id)))
	if (skipped.length) e2eWarn(`Skipped, no broken app: ${skipped.map(e => e.id).join(", ")}`)
	let status = 0
	for (const [index, entry] of entries.entries()) {
		const directory = path.join(root, ".artifacts/proof", entry.id)
		await mkdir(directory, { recursive: true, mode: 0o700 })
		const output = await mkdtemp(path.join(directory, "run-"))
		const requiresAuth =
			options.start || entry.access !== "anonymous" || process.env.E2E_AUTH_API_URL !== undefined
		const result = await pnpm(
			["exec", "playwright", "test", "--config=proof.config.ts"],
			workspace,
			{
				...process.env,
				...startEnv,
				BASE_URL: webUrl,
				E2E_AUTH_API_URL: requiresAuth ? authUrl : undefined,
				E2E_API_DOCS_URL:
					process.env.E2E_API_DOCS_URL ??
					new URL("../docs", authUrl.endsWith("/") ? authUrl : `${authUrl}/`).href,
				E2E_ALLOW_DEFAULT_THROTTLE: process.env.E2E_ALLOW_DEFAULT_THROTTLE ?? "1",
				E2E_SKIP_IDLE_GAP: index > 0 ? "1" : process.env.E2E_SKIP_IDLE_GAP,
				APP_PROVE_START: options.start ? "1" : "0",
				APP_PROVE_FEATURE: entry.id,
				APP_PROVE_OUTPUT: output,
				APP_PROVE_VIDEO: options.video ? "1" : "0",
			}
		)
		if (result !== 0) {
			status = result
			try {
				await writeFile(
					path.join(output, "summary.json"),
					JSON.stringify(
						{
							featureId: entry.id,
							status: "failed",
							failedStep: "Playwright setup",
							steps: [],
							consoleErrors: [],
						},
						null,
						2
					),
					{ flag: "wx", mode: 0o600 }
				)
			} catch (error) {
				if (!(error instanceof Error) || !("code" in error) || error.code !== "EEXIST") throw error
			}
		}
		e2eLog(`Proof for ${entry.id}: ${path.join(output, "summary.json")}`)
	}
	return status
}

try {
	process.exitCode = await main()
} catch (error) {
	e2eWarn(error instanceof Error ? error.message : String(error))
	process.exitCode = 1
}
