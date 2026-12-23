import path from "node:path"
import { defineConfig } from "@playwright/test"

const output = process.env.APP_PROVE_OUTPUT
if (!output || !path.isAbsolute(output)) throw new Error("Set APP_PROVE_OUTPUT via app:prove")

const baseURL = process.env.BASE_URL ?? "http://localhost:3001"
const webPort = Number(process.env.APP_PROVE_WEB_PORT)
const apiPort = Number(process.env.APP_PROVE_API_PORT)
const webHost = new URL(baseURL).hostname.replace(/^\[|\]$/g, "")
const apiOrigin = new URL(process.env.E2E_AUTH_API_URL ?? "http://localhost:3000").origin
const start = process.env.APP_PROVE_START === "1"
if (
	start &&
	(![webPort, apiPort].every(port => Number.isInteger(port) && port > 0 && port <= 65535) ||
		!["localhost", "127.0.0.1", "::1"].includes(webHost))
) {
	throw new Error("Set the local startup addresses through pnpm app:prove --start")
}
const repo = path.resolve(__dirname, "../..")
const webEnv = {
	NEXT_PUBLIC_APP_URL: new URL(baseURL).origin,
	NEXT_PUBLIC_API_BASE_URL: `${apiOrigin}/api`,
	INTERNAL_API_BASE_URL: `${apiOrigin}/api`,
}

export default defineConfig({
	globalSetup: "./global-setup.ts",
	globalTeardown: "./global-teardown.ts",
	testDir: "./proof",
	testMatch: "proof.spec.ts",
	outputDir: path.join(output, ".playwright"),
	reporter: "list",
	workers: 1,
	// As the e2e suite does. A journey that needed it is marked in the evidence.
	retries: process.env.CI ? 2 : 0,
	timeout: 180_000,
	webServer: start
		? [
				{
					command: "pnpm -F @repo/backend start",
					cwd: repo,
					url: `${apiOrigin}/api/v1/health`,
					reuseExistingServer: true,
					timeout: 120_000,
					env: {
						PORT: String(apiPort),
						NODE_ENV: "development",
						CORS_ORIGINS: new URL(baseURL).origin,
						BETTER_AUTH_TRUSTED_ORIGINS: new URL(baseURL).origin,
					},
				},
				{
					command:
						process.env.APP_PROVE_WEB_MODE === "production"
							? `pnpm -F @repo/web build && pnpm -F @repo/web exec next start --hostname ${webHost} --port ${webPort}`
							: `pnpm -F @repo/web exec next dev --turbopack --hostname ${webHost} --port ${webPort}`,
					cwd: repo,
					url: baseURL,
					reuseExistingServer: true,
					timeout: 180_000,
					env: webEnv,
				},
			]
		: undefined,
	use: {
		baseURL,
		channel: process.env.APP_PROVE_CHANNEL,
		headless: process.env.APP_PROVE_HEADED !== "1",
		viewport: {
			width: Number(process.env.APP_PROVE_WIDTH ?? 1280),
			height: Number(process.env.APP_PROVE_HEIGHT ?? 720),
		},
		actionTimeout: 15_000,
		navigationTimeout: 45_000,
	},
})
