import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * The structure half of the guardrails: every module has the pieces the
 * example modules show, so copying an example always produces the full set.
 *
 * Today's gaps live in `KNOWN_GAPS`. It can only shrink: a listed gap that
 * has been filled fails the suite until its entry is removed, the list may not
 * grow past `MAX_KNOWN_GAPS`, and the golden path modules (`examples/todos`,
 * `examples/feature-preview`) may never be listed. A missing piece fails with
 * the path of the missing file.
 *
 * It reads backend and contract files from `@repo/web`'s test task, so
 * `apps/web/turbo.json` adds them to that task's inputs; otherwise Turbo would
 * replay a cached pass after a backend spec is deleted.
 */

const root = join(__dirname, "../../..")
const backendModules = join(root, "apps/backend/src/modules/v1")
const contracts = join(root, "packages/contracts/src/modules/v1")
const webFeatures = join(root, "apps/web/features")

/**
 * Golden-path modules: complete, and never allowlisted. Their web side is
 * `features/todos/` (todos) and `core/components/feature-preview-badge.tsx`.
 */
const GOLDEN_PATH = ["examples/todos", "examples/feature-preview"]

/**
 * Pieces known to be missing today, as repo-relative paths. Remove an entry
 * when its file lands; never add one for a golden-path module.
 */
const KNOWN_GAPS = new Set([
	// diagnostics: development-only, deliberately not a contract route.
	"packages/contracts/src/modules/v1/diagnostics/diagnostics.contract.ts",
	"apps/backend/src/modules/v1/diagnostics/diagnostics.service.spec.ts",
	"apps/backend/src/modules/v1/diagnostics/diagnostics.controller.spec.ts",
	// health: covered by e2e specs in apps/backend/test/ today.
	"packages/contracts/src/modules/v1/health/health.schema.test.ts",
	"apps/backend/src/modules/v1/health/health.service.spec.ts",
	"apps/backend/src/modules/v1/health/health.controller.spec.ts",
	// me: no service yet.
	"apps/backend/src/modules/v1/me/me.service.spec.ts",
	// rbac: covered by e2e specs in apps/backend/test/ today.
	"packages/contracts/src/modules/v1/rbac/rbac.schema.test.ts",
	"apps/backend/src/modules/v1/rbac/rbac-admin.service.spec.ts",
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

/**
 * The size of `KNOWN_GAPS` today. Lower it when a gap closes; raising it is the
 * one way to add a gap, so it shows up in review as a deliberate change.
 */
const MAX_KNOWN_GAPS = 18

const rel = (path: string) => path.slice(root.length + 1)
const dirs = (path: string) =>
	readdirSync(path).filter(name => statSync(join(path, name)).isDirectory())

const files = (path: string) =>
	readdirSync(path).filter(name => statSync(join(path, name)).isFile())
const isSourceOf = (kind: "controller" | "service") => (name: string) =>
	name.endsWith(`.${kind}.ts`)

/**
 * Backend modules: every folder, at any depth, that holds a controller or a
 * service. A folder holding only a `*.module.ts` that imports child modules
 * (`examples/`) has nothing to test and is not one.
 */
function moduleDirs(base: string, prefix = ""): string[] {
	const found: string[] = []
	for (const name of dirs(base)) {
		const path = join(base, name)
		const own = files(path)
		if (own.some(isSourceOf("controller")) || own.some(isSourceOf("service"))) {
			found.push(`${prefix}${name}`)
		}
		found.push(...moduleDirs(path, `${prefix}${name}/`))
	}
	return found
}

/**
 * The files a backend module must have, as absolute paths: its contract, a
 * schema test when the contract has a schema file, and a spec beside every
 * controller and service it has. A module with no service still needs
 * `<name>.service.spec.ts`: the service is where its logic and spec belong.
 */
export function requiredModuleFiles(module: string): string[] {
	const name = module.split("/").at(-1) ?? module
	const contractDir = join(contracts, module)
	const backendDir = join(backendModules, module)
	const own = files(backendDir)
	const services = own.filter(isSourceOf("service"))
	const specsFor = (sources: string[]) =>
		sources.map(source => join(backendDir, source.replace(/\.ts$/, ".spec.ts")))
	const required = [
		join(contractDir, `${name}.contract.ts`),
		...(services.length > 0 ? specsFor(services) : [join(backendDir, `${name}.service.spec.ts`)]),
		...specsFor(own.filter(isSourceOf("controller"))),
	]
	if (existsSync(join(contractDir, `${name}.schema.ts`))) {
		required.push(join(contractDir, `${name}.schema.test.ts`))
	}
	return required
}

/** Present, and a real test file rather than an empty placeholder. */
const satisfied = (file: string) =>
	existsSync(file) &&
	(!/\.(spec|test)\.ts$/.test(file) || /\bdescribe\(/.test(readFileSync(file, "utf8")))

const modules = moduleDirs(backendModules)
const features = dirs(webFeatures)

describe("architecture: backend modules have a contract, schema test, service spec and controller spec", () => {
	// Every module known today must still be found, so a discovery bug cannot
	// silently drop one. New modules (`pnpm gen:module`) are found and checked
	// by the per-module test below.
	it("finds every known module, including both golden-path examples", () => {
		expect(modules).toEqual(
			expect.arrayContaining([...GOLDEN_PATH, "diagnostics", "health", "me", "rbac", "tickets"])
		)
	})

	it.each(modules)("%s", module => {
		const missing = requiredModuleFiles(module)
			.filter(file => !satisfied(file))
			.map(rel)
			.filter(file => !KNOWN_GAPS.has(file))
		expect(missing, `${module} is missing: ${missing.join(", ")}`).toEqual([])
	})
})

describe("architecture: web features keep the api/ + components/ layout", () => {
	it.each(features)("%s", feature => {
		const missing = ["api", "components"]
			.map(part => join(webFeatures, feature, part))
			.filter(path => !existsSync(path) || !statSync(path).isDirectory())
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

	it(`holds at most ${MAX_KNOWN_GAPS} gaps (a new gap means raising the cap in review)`, () => {
		expect(KNOWN_GAPS.size).toBeLessThanOrEqual(MAX_KNOWN_GAPS)
	})

	it("lists only gaps that are still open (remove an entry once its file lands)", () => {
		const filled = [...KNOWN_GAPS].filter(gap => satisfied(join(root, gap)))
		expect(filled, `filled gaps to remove from KNOWN_GAPS: ${filled.join(", ")}`).toEqual([])
	})
})
