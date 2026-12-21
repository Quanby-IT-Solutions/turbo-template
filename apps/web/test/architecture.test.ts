import { existsSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * The structure half of the guardrails: every module has the pieces the
 * example modules show, so copying an example always produces the full set.
 *
 * Today's gaps live in `KNOWN_GAPS`. It can only shrink: a listed gap that
 * has been filled fails the suite until its entry is removed, and the golden
 * path modules (`examples/todos`, `examples/feature-preview`) may never be
 * listed. A missing piece fails with the path of the missing file.
 */

const root = join(__dirname, "../../..")
const backendModules = join(root, "apps/backend/src/modules/v1")
const contracts = join(root, "packages/contracts/src/modules/v1")
const webFeatures = join(root, "apps/web/features")

/** Golden-path modules: complete, and never allowlisted. */
const GOLDEN_PATH = ["examples/todos", "examples/feature-preview"]

/**
 * Pieces known to be missing today, as repo-relative paths. Remove an entry
 * when its file lands; never add one for a golden-path module.
 */
const KNOWN_GAPS = new Set([
	// diagnostics: development-only, deliberately not a contract route (GR-6).
	"packages/contracts/src/modules/v1/diagnostics/diagnostics.contract.ts",
	"apps/backend/src/modules/v1/diagnostics/diagnostics.service.spec.ts",
	"apps/backend/src/modules/v1/diagnostics/diagnostics.controller.spec.ts",
	// health: covered by e2e specs in apps/backend/test/ today.
	"packages/contracts/src/modules/v1/health/health.schema.test.ts",
	"apps/backend/src/modules/v1/health/health.service.spec.ts",
	"apps/backend/src/modules/v1/health/health.controller.spec.ts",
	// me: no service yet.
	"apps/backend/src/modules/v1/me/me.service.spec.ts",
	// rbac: covered by e2e specs; its service is rbac-admin.service.ts.
	"packages/contracts/src/modules/v1/rbac/rbac.schema.test.ts",
	"apps/backend/src/modules/v1/rbac/rbac.service.spec.ts",
	"apps/backend/src/modules/v1/rbac/rbac.controller.spec.ts",
	// Web features without the api/ + components/ layout.
	"apps/web/features/dashboard/api",
	"apps/web/features/home/api",
	"apps/web/features/home/components",
	"apps/web/features/legal/api",
	"apps/web/features/legal/components",
	"apps/web/features/pwa/api",
	"apps/web/features/sentry-diagnostics/api",
	"apps/web/features/tickets/components",
])

const rel = (path: string) => path.slice(root.length + 1)
const dirs = (path: string) =>
	readdirSync(path).filter(name => statSync(join(path, name)).isDirectory())

/**
 * Backend modules: a folder holding `<name>.module.ts`. A folder whose
 * sub-folders are modules (`examples/`) only aggregates them and is skipped.
 */
function moduleDirs(base: string, prefix = ""): string[] {
	const found: string[] = []
	for (const name of dirs(base)) {
		const path = join(base, name)
		const children = moduleDirs(path, `${prefix}${name}/`)
		if (children.length > 0) found.push(...children)
		else if (existsSync(join(path, `${name}.module.ts`))) found.push(`${prefix}${name}`)
	}
	return found
}

/** The files a backend module must have, as absolute paths. */
export function requiredModuleFiles(module: string): string[] {
	const name = module.split("/").at(-1) ?? module
	const contractDir = join(contracts, module)
	const backendDir = join(backendModules, module)
	const required = [
		join(contractDir, `${name}.contract.ts`),
		join(backendDir, `${name}.service.spec.ts`),
		join(backendDir, `${name}.controller.spec.ts`),
	]
	if (existsSync(join(contractDir, `${name}.schema.ts`))) {
		required.push(join(contractDir, `${name}.schema.test.ts`))
	}
	return required
}

const modules = moduleDirs(backendModules)
const features = dirs(webFeatures)

describe("architecture: backend modules have a contract, schema test, service spec and controller spec", () => {
	it("finds the modules, including both golden-path examples", () => {
		expect(modules).toEqual(expect.arrayContaining([...GOLDEN_PATH, "tickets", "me", "health"]))
	})

	it.each(modules)("%s", module => {
		const missing = requiredModuleFiles(module)
			.filter(file => !existsSync(file))
			.map(rel)
			.filter(file => !KNOWN_GAPS.has(file))
		expect(missing, `${module} is missing: ${missing.join(", ")}`).toEqual([])
	})
})

describe("architecture: web features keep the api/ + components/ layout", () => {
	it.each(features)("%s", feature => {
		const missing = ["api", "components"]
			.map(part => join(webFeatures, feature, part))
			.filter(path => !existsSync(path))
			.map(rel)
			.filter(path => !KNOWN_GAPS.has(path))
		expect(missing, `features/${feature} is missing: ${missing.join(", ")}`).toEqual([])
	})
})

describe("architecture: the known-gaps allowlist only shrinks", () => {
	it("never lists a golden-path module or feature", () => {
		const golden = [...KNOWN_GAPS].filter(
			gap =>
				GOLDEN_PATH.some(module => gap.includes(`/${module}/`)) || gap.includes("/features/todos/")
		)
		expect(golden).toEqual([])
	})

	it("lists only gaps that are still open (remove an entry once its file lands)", () => {
		const filled = [...KNOWN_GAPS].filter(gap => existsSync(join(root, gap)))
		expect(filled, `filled gaps to remove from KNOWN_GAPS: ${filled.join(", ")}`).toEqual([])
	})
})
