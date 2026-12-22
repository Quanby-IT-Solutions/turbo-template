import type { FeatureMapEntry } from "./feature-map.ts"

export function pageRoute(file: string): string | undefined {
	const segments = file.split("/")
	if (!/^page\.(tsx?|jsx?)$/.test(segments.pop() ?? "")) return undefined
	if (segments.some(segment => segment.startsWith("_"))) return undefined

	const route: string[] = []
	for (const segment of segments) {
		if (segment.startsWith("@") || /^\([^)]*\)$/.test(segment)) continue
		const intercept = /^(\(\.\.\.\)|\(\.\.\)\(\.\.\)|\(\.\.\)|\(\.\))(.+)$/.exec(segment)
		if (intercept) {
			const [, marker, destination] = intercept
			const levels = marker === "(...)" ? route.length : (marker?.match(/\(\.\.\)/g)?.length ?? 0)
			route.splice(Math.max(0, route.length - levels))
			route.push(destination ?? "")
		} else {
			route.push(segment.replace(/^%5f/i, "_"))
		}
	}
	return `/${route.join("/")}`
}

export function featureMapIssues(
	entries: readonly FeatureMapEntry[],
	pages: readonly string[],
	specs: readonly string[]
): string[] {
	const issues: string[] = []
	const ids = new Set<string>()
	const coveredRoutes = new Set<string>()
	const coveredSpecs = new Set<string>()
	const existingSpecs = new Set(specs)
	const hint = "Update packages/e2e-web/feature-map.ts."

	for (const entry of entries) {
		const prefix = `Feature map entry ${JSON.stringify(entry.id)}`
		if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.id))
			issues.push(`${prefix} needs a kebab-case id. ${hint}`)
		if (ids.has(entry.id))
			issues.push(`Duplicate feature map id ${JSON.stringify(entry.id)}. ${hint}`)
		ids.add(entry.id)

		const needed = [
			!entry.name.trim() && "a name",
			(entry.routes.length === 0 || entry.routes.some(route => !route.startsWith("/"))) &&
				"a route",
			(entry.steps.length === 0 || entry.steps.some(step => !step.trim())) && "user steps",
			!entry.spec.trim() && "a spec",
		].filter(Boolean)
		if (needed.length) issues.push(`${prefix} needs ${needed.join(", ")}. ${hint}`)
		if (entry.spec.trim() && !existingSpecs.has(entry.spec)) {
			issues.push(`${prefix} names missing spec ${JSON.stringify(entry.spec)}. ${hint}`)
		}
		for (const route of entry.routes) coveredRoutes.add(route)
		coveredSpecs.add(entry.spec)
	}

	for (const route of new Set(pages)) {
		if (!coveredRoutes.has(route)) {
			issues.push(`Page route ${JSON.stringify(route)} has no feature map entry. ${hint}`)
		}
	}
	for (const spec of specs) {
		if (!coveredSpecs.has(spec)) {
			issues.push(`Playwright spec ${JSON.stringify(spec)} has no feature map entry. ${hint}`)
		}
	}
	return issues
}
