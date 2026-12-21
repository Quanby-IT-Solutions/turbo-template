import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

/**
 * The structure half of the guardrails: every module has the pieces the
 * example modules show, so copying an example always produces the full set.
 *
 * Today's gaps live in `KNOWN_GAPS`. It can only shrink: it must equal the set
 * of pieces missing right now (so a filled gap, a typo or a gap reserved ahead
 * of time all fail), its size must equal `KNOWN_GAPS_COUNT` (so closing a gap
 * lowers the count, and a new entry is a visible `KNOWN_GAPS` change in
 * review), and the golden path modules
 * (`examples/todos`, `examples/feature-preview`) may never be listed. A
 * missing piece fails with the path of the missing file.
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
const GOLDEN_WEB = ["apps/web/features/todos", "apps/web/core/components/feature-preview-badge.tsx"]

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
 * The size of `KNOWN_GAPS` today, asserted exactly. Lower it when a gap
 * closes. A gap added on its own raises it; one swapped for a closed gap
 * shows up in review only as the `KNOWN_GAPS` diff.
 */
const KNOWN_GAPS_COUNT = 18

const rel = (path: string) => path.slice(root.length + 1)
const dirs = (path: string) =>
	readdirSync(path).filter(name => statSync(join(path, name)).isDirectory())

const files = (path: string) =>
	readdirSync(path).filter(name => statSync(join(path, name)).isFile())
const isSourceOf = (kind: "controller" | "service" | "module") => (name: string) =>
	name.endsWith(`.${kind}.ts`)
const isPlainSource = (name: string) =>
	name.endsWith(".ts") && !/\.(spec|test|module)\.ts$/.test(name)

/**
 * Backend modules: every folder, at any depth, that holds a controller or a
 * service, or a `*.module.ts` beside other source (a processor, gateway, ...).
 * A folder holding only a `*.module.ts` that imports child modules
 * (`examples/`) has nothing to test and is not one. A route-less module
 * (a queue processor) under `modules/v1` therefore needs a contract and a
 * service spec too; infrastructure modules belong in `src/common/` instead.
 */
function moduleDirs(base: string, prefix = ""): string[] {
	const found: string[] = []
	for (const name of dirs(base)) {
		const path = join(base, name)
		const own = files(path)
		if (
			own.some(isSourceOf("controller")) ||
			own.some(isSourceOf("service")) ||
			(own.some(isSourceOf("module")) && own.some(isPlainSource))
		) {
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
function requiredModuleFiles(module: string): string[] {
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

const missingFeatureParts = (feature: string) =>
	["api", "components"]
		.map(part => join(webFeatures, feature, part))
		.filter(path => !existsSync(path) || !statSync(path).isDirectory())
		.map(rel)

/** Every required piece missing right now, across all modules and features. */
const openGaps = [
	...modules.flatMap(module =>
		requiredModuleFiles(module)
			.filter(file => !satisfied(file))
			.map(rel)
	),
	...features.flatMap(missingFeatureParts),
]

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
		const missing = missingFeatureParts(feature).filter(path => !KNOWN_GAPS.has(path))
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

	it(`holds exactly ${KNOWN_GAPS_COUNT} gaps (lower the count when one closes)`, () => {
		expect(KNOWN_GAPS.size).toBe(KNOWN_GAPS_COUNT)
	})

	it("equals the gaps open today (no filled, misspelled or reserved entries, none unlisted)", () => {
		const open = new Set(openGaps)
		const notOpen = [...KNOWN_GAPS].filter(gap => !open.has(gap))
		expect(
			notOpen,
			`KNOWN_GAPS entries that are not an open gap (filled, misspelled or reserved): ${notOpen.join(", ")}`
		).toEqual([])
		const unlisted = openGaps.filter(gap => !KNOWN_GAPS.has(gap))
		expect(unlisted, `open gaps not in KNOWN_GAPS: ${unlisted.join(", ")}`).toEqual([])
	})
})

describe("architecture: the golden path is complete on the web too", () => {
	it.each(GOLDEN_WEB)("%s exists", path => {
		expect(existsSync(join(root, path)), `${path} is missing`).toBe(true)
	})
})
