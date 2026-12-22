import assert from "node:assert/strict"
import { readdirSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { it } from "node:test"

import { featureMapIssues, pageRoute } from "./feature-map-check.ts"
import { featureMap, type FeatureMapEntry } from "./feature-map.ts"

const feature: FeatureMapEntry = {
	id: "home",
	name: "Home",
	routes: ["/"],
	access: "anonymous",
	steps: ["Open the home page and check the welcome heading."],
	spec: "tests/home.spec.ts",
	critical: false,
}

function filesUnder(directory: string): string[] {
	return readdirSync(directory, { recursive: true, withFileTypes: true })
		.filter(entry => entry.isFile())
		.map(entry => relative(directory, join(entry.parentPath, entry.name)).split(sep).join("/"))
		.sort()
}

void it("maps every application page and Playwright spec", context => {
	const pages = new Set(
		filesUnder(join(import.meta.dirname, "../../apps/web/app")).flatMap(
			file => pageRoute(file) ?? []
		)
	)
	const specs = filesUnder(join(import.meta.dirname, "tests"))
		.filter(file => file.endsWith(".spec.ts"))
		.map(file => `tests/${file}`)
	const issues = featureMapIssues(featureMap, [...pages], specs)
	assert.equal(issues.length, 0, issues.join("\n"))
	context.diagnostic(
		`${featureMap.length} entries cover ${pages.size} web page routes and ${specs.length} Playwright specs`
	)
})

void it("reads root, grouped and dynamic page routes without counting private folders or handlers", () => {
	assert.equal(pageRoute("page.tsx"), "/")
	assert.equal(pageRoute("(site)/(protected)/@main/orders/[id]/page.tsx"), "/orders/[id]")
	assert.equal(pageRoute("files/[...path]/page.tsx"), "/files/[...path]")
	assert.equal(pageRoute("feed/@modal/(..)photo/[id]/page.tsx"), "/photo/[id]")
	assert.equal(pageRoute("%5Fstatus/page.tsx"), "/_status")
	assert.equal(pageRoute("_fixtures/page.tsx"), undefined)
	assert.equal(pageRoute("api/health/route.ts"), undefined)
})

void it("reports an incomplete scaffold, a missing spec and uncovered pages or specs", () => {
	const issues = featureMapIssues(
		[
			{ ...feature, id: "generated", routes: [], steps: [], spec: "" },
			{ ...feature, spec: "tests/deleted.spec.ts" },
		],
		["/", "/account"],
		["tests/home.spec.ts"]
	)
	assert.deepEqual(issues, [
		'Feature map entry "generated" needs a route, user steps, a spec. Update packages/e2e-web/feature-map.ts.',
		'Feature map entry "home" names missing spec "tests/deleted.spec.ts". Update packages/e2e-web/feature-map.ts.',
		'Page route "/account" has no feature map entry. Update packages/e2e-web/feature-map.ts.',
		'Playwright spec "tests/home.spec.ts" has no feature map entry. Update packages/e2e-web/feature-map.ts.',
	])
})

void it("accepts complete coverage and rejects duplicate feature ids", () => {
	assert.deepEqual(featureMapIssues([feature], ["/"], ["tests/home.spec.ts"]), [])
	assert.deepEqual(featureMapIssues([feature, feature], ["/"], ["tests/home.spec.ts"]), [
		'Duplicate feature map id "home". Update packages/e2e-web/feature-map.ts.',
	])
})
