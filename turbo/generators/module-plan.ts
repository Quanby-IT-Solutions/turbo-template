import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

/**
 * `pnpm gen:module <name>`: one vertical slice on the golden path.
 *
 * The plan is pure (a name in, files and registry edits out), so it is unit
 * tested without running Turbo; `config.ts` only wires it into `turbo gen`.
 * Templates live in `./templates/*.hbs` with `{{kebab}}`, `{{camel}}`,
 * `{{pascal}}`, `{{snake}}` and `{{title}}` placeholders.
 *
 * It writes the Drizzle table but no migration: migrations are reviewed on
 * their own, so the generator prints the `pnpm db:generate` step instead.
 */

export type ModuleNames = {
	kebab: string
	camel: string
	pascal: string
	snake: string
	title: string
}

export type PlannedFile = { path: string; content: string }

/** Insert `insert` immediately before or after the first match of `anchor`. */
export type PlannedEdit = {
	path: string
	anchor: RegExp
	position: "before" | "after"
	insert: string
}

export type ModulePlan = { names: ModuleNames; files: PlannedFile[]; edits: PlannedEdit[] }

const KEBAB = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/
const RESERVED_WORDS = new Set([
	"any",
	"arguments",
	"await",
	"boolean",
	"break",
	"case",
	"catch",
	"class",
	"const",
	"continue",
	"debugger",
	"declare",
	"default",
	"delete",
	"do",
	"else",
	"enum",
	"eval",
	"export",
	"extends",
	"false",
	"finally",
	"for",
	"function",
	"if",
	"implements",
	"import",
	"in",
	"instanceof",
	"interface",
	"let",
	"new",
	"null",
	"number",
	"package",
	"private",
	"protected",
	"public",
	"return",
	"static",
	"string",
	"super",
	"switch",
	"symbol",
	"this",
	"throw",
	"true",
	"try",
	"type",
	"typeof",
	"undefined",
	"var",
	"void",
	"while",
	"with",
	"yield",
])
const RESERVED_BINDINGS = new Set([
	"authorId",
	"createTable",
	"db",
	"defineRelations",
	"docs",
	"desc",
	"eq",
	"index",
	"Injectable",
	"ORPCError",
	"payload",
	"primaryKey",
	"row",
	"V1Inputs",
])
// Resolved from the repo root, not import.meta: `turbo gen` may load this as CommonJS.
const TEMPLATES = "turbo/generators/templates"

const BACKEND = "apps/backend/src/modules/v1"
const CONTRACTS = "packages/contracts/src/modules/v1"
const FEATURES = "apps/web/features"
const V1_MODULE = `${BACKEND}/v1.module.ts`
const V1_CONTRACT = `${CONTRACTS}/v1.contract.ts`
const DB_SCHEMA = "packages/db/src/schema.ts"
const FEATURE_MAP = "packages/e2e-web/feature-map.ts"

export function moduleNames(kebab: string): ModuleNames {
	const words = kebab.split("-")
	const cap = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)
	return {
		kebab,
		camel: words.map((word, i) => (i === 0 ? word : cap(word))).join(""),
		pascal: words.map(cap).join(""),
		snake: words.join("_"),
		title: cap(words.join(" ")),
	}
}

/** `true`, or the reason the name cannot be used (Inquirer's validate shape). */
export function validateModuleName(name: string, root: string): true | string {
	if (!KEBAB.test(name)) {
		return `"${name}" must be kebab-case: lowercase words joined by single hyphens, starting with a letter (e.g. "widget-notes").`
	}
	const { camel, pascal } = moduleNames(name)
	const read = (file: string) => readFileSync(path.join(root, file), "utf8")
	if (
		RESERVED_WORDS.has(camel) ||
		RESERVED_BINDINGS.has(camel) ||
		new RegExp(`\\b${pascal}Module\\b`).test(read(V1_MODULE))
	) {
		return `"${name}" is reserved or conflicts with a generated TypeScript binding; choose a different kebab-case name.`
	}
	const taken = [
		`${BACKEND}/${name}`,
		`${BACKEND}/examples/${name}`,
		`${CONTRACTS}/${name}`,
		`${CONTRACTS}/examples/${name}`,
		`${FEATURES}/${name}`,
	].filter(dir => existsSync(path.join(root, dir)))
	if (new RegExp(`^export const ${camel}\\b`, "m").test(read(DB_SCHEMA))) {
		taken.push(`${DB_SCHEMA} (table export "${camel}")`)
	}
	if (new RegExp(`^\\s+${camel}:`, "m").test(read(V1_CONTRACT))) {
		taken.push(`${V1_CONTRACT} (router key "${camel}")`)
	}
	if (new RegExp(`\\bid\\s*:\\s*["']${name}["']`).test(read(FEATURE_MAP))) {
		taken.push(`${FEATURE_MAP} (feature id "${name}")`)
	}
	return taken.length > 0 ? `"${name}" already exists: ${taken.join(", ")}` : true
}

function render(template: string, names: ModuleNames, root: string): string {
	const source = readFileSync(path.join(root, TEMPLATES, `${template}.hbs`), "utf8")
	return source.replace(
		/\{\{(kebab|camel|pascal|snake|title)\}\}/g,
		(_, key: keyof ModuleNames) => names[key]
	)
}

export function planModule(name: string, root: string): ModulePlan {
	const valid = validateModuleName(name, root)
	if (valid !== true) throw new Error(valid)
	const n = moduleNames(name)
	const file = (target: string, template: string): PlannedFile => ({
		path: target,
		content: render(template, n, root),
	})
	return {
		names: n,
		files: [
			file(`${CONTRACTS}/${n.kebab}/${n.kebab}.schema.ts`, "schema.ts"),
			file(`${CONTRACTS}/${n.kebab}/${n.kebab}.schema.test.ts`, "schema.test.ts"),
			file(`${CONTRACTS}/${n.kebab}/${n.kebab}.contract.ts`, "contract.ts"),
			file(`${BACKEND}/${n.kebab}/${n.kebab}.module.ts`, "module.ts"),
			file(`${BACKEND}/${n.kebab}/${n.kebab}.controller.ts`, "controller.ts"),
			file(`${BACKEND}/${n.kebab}/${n.kebab}.controller.spec.ts`, "controller.spec.ts"),
			file(`${BACKEND}/${n.kebab}/${n.kebab}.service.ts`, "service.ts"),
			file(`${BACKEND}/${n.kebab}/${n.kebab}.service.spec.ts`, "service.spec.ts"),
			file(`${FEATURES}/${n.kebab}/api/${n.kebab}.hooks.ts`, "hooks.ts"),
			file(`${FEATURES}/${n.kebab}/api/${n.kebab}.hooks.test.tsx`, "hooks.test.tsx"),
			file(`${FEATURES}/${n.kebab}/components/${n.kebab}-view.tsx`, "view.tsx"),
			file(`${FEATURES}/${n.kebab}/components/${n.kebab}-view.test.tsx`, "view.test.tsx"),
		],
		edits: [
			{
				path: V1_CONTRACT,
				anchor: /\n\/\*\*\n \* V1 contract router/,
				position: "before",
				insert: `import { ${n.camel}Contract } from "./${n.kebab}/${n.kebab}.contract.js"\n`,
			},
			{
				path: V1_CONTRACT,
				anchor: /oc\.router\(\{\n/,
				position: "after",
				insert: `\t\t${n.camel}: ${n.camel}Contract,\n`,
			},
			{
				path: V1_MODULE,
				anchor: /\n@Module\(\{/,
				position: "before",
				insert: `import { ${n.pascal}Module } from "./${n.kebab}/${n.kebab}.module"\n`,
			},
			{
				path: V1_MODULE,
				anchor: /imports: \[\n/,
				position: "after",
				insert: `\t\t${n.pascal}Module,\n`,
			},
			{
				path: DB_SCHEMA,
				anchor: /\nexport const relations = defineRelations\(/,
				position: "before",
				insert: render("table.ts", n, root),
			},
			{
				path: DB_SCHEMA,
				anchor: /export const schema = Object\.assign\(\n\t\{\n/,
				position: "after",
				insert: `\t\t${n.camel},\n`,
			},
			{
				path: FEATURE_MAP,
				anchor: /export const featureMap: readonly FeatureMapEntry\[\] = \[\n/,
				position: "after",
				insert: render("feature-map-entry.ts", n, root),
			},
		],
	}
}

/** Write the files (never overwriting) and apply the edits under `root`. */
export function applyPlan(plan: ModulePlan, root: string): string[] {
	for (const file of plan.files) {
		if (existsSync(path.join(root, file.path))) throw new Error(`${file.path} already exists`)
	}
	const sources = new Map<string, string>()
	for (const edit of plan.edits) {
		const source = sources.get(edit.path) ?? readFileSync(path.join(root, edit.path), "utf8")
		const match = edit.anchor.exec(source)
		if (!match) throw new Error(`${edit.path}: anchor ${String(edit.anchor)} not found`)
		const at = edit.position === "before" ? match.index : match.index + match[0].length
		sources.set(edit.path, source.slice(0, at) + edit.insert + source.slice(at))
	}
	for (const file of plan.files) {
		mkdirSync(path.dirname(path.join(root, file.path)), { recursive: true })
		writeFileSync(path.join(root, file.path), file.content)
	}
	for (const [file, source] of sources) writeFileSync(path.join(root, file), source)
	return [...plan.files.map(file => file.path), ...sources.keys()]
}
