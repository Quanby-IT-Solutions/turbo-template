import { execFileSync, spawnSync } from "node:child_process"
import { parseArgs } from "node:util"

import { pageRoute } from "../feature-map-check.ts"
import type { FeatureMapEntry } from "../feature-map.ts"

export function parseProofArgs(args: string[]) {
	const { values, positionals } = parseArgs({
		args,
		allowPositionals: true,
		options: {
			all: { type: "boolean", default: false },
			changed: { type: "boolean", default: false },
			start: { type: "boolean", default: false },
			video: { type: "boolean", default: false },
			help: { type: "boolean", default: false, short: "h" },
		},
	})
	const [featureId] = positionals
	if (
		!values.help &&
		((values.all && values.changed) ||
			positionals.length !== (values.changed || values.all ? 0 : 1) ||
			(featureId && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(featureId)))
	) {
		throw new Error(
			"Choose one feature ID, --changed or --all. Run pnpm app:prove --help for usage."
		)
	}
	return { featureId, ...values }
}

export function changedFiles(root: string, env = process.env): string[] {
	const options = { cwd: root, encoding: "utf8" as const, env }
	const mergeBase = (ref: string) => {
		const result = spawnSync("git", ["merge-base", "HEAD", ref], options)
		return result.status === 0 ? result.stdout.trim() : undefined
	}
	const base = mergeBase("refs/remotes/origin/dev") ?? mergeBase("refs/heads/dev")
	if (!base)
		throw new Error(
			"Cannot find a shared commit with dev. Fetch origin/dev before using --changed."
		)
	const diff = execFileSync(
		"git",
		["diff", "--name-only", "--no-renames", "-z", base, "--"],
		options
	)
	const untracked = execFileSync(
		"git",
		["ls-files", "--others", "--exclude-standard", "-z"],
		options
	)
	return [...new Set((diff + untracked).split("\0").filter(Boolean))]
}

const featureRoutes: Record<string, readonly string[]> = {
	"auth/login": ["/login"],
	"auth/forgot-password": ["/forgot-password"],
	"auth/register": ["/register"],
	"auth/reset-password": ["/reset-password"],
	"auth/verify-email": ["/verify-email"],
	"dashboard": ["/dashboard", "/account", "/todos", "/submit-ticket", "/user-management"],
	"home": ["/"],
	"sentry-diagnostics": ["/sentry-diagnostics"],
	"tickets": ["/submit-ticket"],
	"todos": ["/todos", "/examples/todos"],
	"user-management": ["/user-management", "/dashboard"],
}

const apiReference = "/api/v1/docs"

function touchesEntry(entry: FeatureMapEntry, file: string): boolean {
	if (file === `packages/e2e-web/${entry.spec}` || file === "packages/e2e-web/feature-map.ts")
		return true
	const hasWebRoute = entry.routes.some(route => !route.startsWith("/api/"))
	if (file.startsWith("apps/web/app/")) {
		const local = file.slice("apps/web/app/".length)
		const route = pageRoute(local)
		if (route) return entry.routes.includes(route)
		if (/^(serwist|ingest)\//.test(local)) return hasWebRoute
		const parent = local.split("/").slice(0, -1).join("/")
		const subtree = pageRoute(parent ? `${parent}/page.tsx` : "page.tsx")
		return (
			hasWebRoute &&
			(subtree === "/" ||
				entry.routes.some(path => path === subtree || path.startsWith(`${subtree}/`)))
		)
	}
	if (file.startsWith("apps/web/features/")) {
		const local = file.slice("apps/web/features/".length)
		const [first, second] = local.split("/")
		const ownedRoutes = featureRoutes[`${first}/${second}`] ?? featureRoutes[first ?? ""]
		return hasWebRoute && (!ownedRoutes || entry.routes.some(route => ownedRoutes.includes(route)))
	}
	if (file.startsWith("apps/web/")) return hasWebRoute
	if (file === "packages/e2e-web/scalar-bundle.ts") return entry.routes.includes(apiReference)
	if (file.startsWith("packages/e2e-web/") && !file.startsWith("packages/e2e-web/tests/"))
		return true
	if (/^apps\/backend\/src\/config\/(docs-page|scalar-bundle|open-api)/.test(file))
		return entry.routes.includes(apiReference)
	if (file.startsWith("apps/backend/") || /^packages\/(auth|contracts|db)\//.test(file)) return true
	return false
}

export function changedEntries(
	entries: readonly FeatureMapEntry[],
	files: readonly string[]
): FeatureMapEntry[] {
	return entries.filter(entry => files.some(file => touchesEntry(entry, file)))
}

/**
 * Journeys that also need a second web app whose session service is
 * unreachable. A deployed environment has none, so there they are skipped.
 */
export const NEEDS_BROKEN_APP: readonly string[] = [
	"cache-session-page",
	"dashboard-guard",
	"dashboard-server-error",
	"offline-dashboard-return",
	"retry-dashboard",
	"todos-example-guard",
]

export function splitRunnable(entries: readonly FeatureMapEntry[], env: NodeJS.ProcessEnv) {
	const blocked = (entry: FeatureMapEntry) =>
		!env.APP_PROVE_UNAVAILABLE_URL && NEEDS_BROKEN_APP.includes(entry.id)
	return { entries: entries.filter(e => !blocked(e)), skipped: entries.filter(blocked) }
}
