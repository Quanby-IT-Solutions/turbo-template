import { execFileSync } from "node:child_process"
import path from "node:path"
import type { PlopTypes } from "@turbo/gen"

import { applyPlan, planModule, validateModuleName } from "./module-plan"

/**
 * `pnpm gen:module <name>` scaffolds a vertical slice on the golden path:
 * contract + schema (+ test), Drizzle table, Nest module, controller (+ spec),
 * service (+ spec) and a web feature (`api/` hooks, `components/`). See
 * `module-plan.ts` for what is written where.
 */
export default function generator(plop: PlopTypes.NodePlopAPI): void {
	const root = plop.getDestBasePath()

	plop.setGenerator("module", {
		description: "A contract, backend module and web feature on the golden path",
		prompts: [
			{
				type: "input",
				name: "name",
				message: "Module name (kebab-case, e.g. widget-notes):",
				validate: (input: string) => validateModuleName(input, root),
			},
		],
		actions: [
			answers => {
				const name = String((answers as { name?: unknown } | undefined)?.name ?? "")
				const plan = planModule(name, root)
				const written = applyPlan(plan, root)
				// Match the repo's formatting (and import order) before anyone runs lint.
				execFileSync(path.join(root, "node_modules/.bin/prettier"), ["--write", ...written], {
					cwd: root,
					stdio: "ignore",
				})
				const { kebab } = plan.names
				return [
					`Created ${plan.files.length} files and registered ${kebab} in ${[...new Set(plan.edits.map(e => e.path))].join(", ")}.`,
					"Next:",
					"  1. pnpm db:generate   (writes the migration for the new table; review it in its own commit)",
					`  2. render <${plan.names.pascal}View /> from a page under apps/web/app/`,
					`  3. Complete the "${kebab}" routes, steps and Playwright spec in packages/e2e-web/feature-map.ts. The feature map test fails until then.`,
					"  4. pnpm lint && pnpm typecheck && pnpm test",
				].join("\n")
			},
		],
	})
}
