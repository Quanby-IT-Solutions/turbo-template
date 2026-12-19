import { existsSync, readdirSync, readFileSync } from "node:fs"
import * as path from "node:path"

/**
 * Workspace boundaries and dependency direction, in one table. Both lint rules
 * below and their messages read from it, so the map and the check cannot
 * drift apart.
 *
 *   apps/web     ──► @repo/contracts, @repo/observability (client-safe)
 *   apps/backend ──► @repo/contracts, @repo/db, @repo/auth, @repo/observability
 *   packages/*   ──► other packages through their public exports, never apps/*
 *
 * Every workspace imports another one only through its `@repo/<name>` alias
 * and that package's `exports`, never through a relative path or `src/`.
 *
 * @type {Record<string, { allow: string[], reason: string }>}
 */
export const DEPENDENCY_TABLE = {
	"apps/web": {
		allow: ["@repo/contracts", "@repo/observability", "@repo/eslint-config"],
		reason:
			"The web app ships to the browser; server-only code (database, auth, the backend) stays in apps/backend. Call the backend's API instead.",
	},
	"apps/backend": {
		allow: [
			"@repo/contracts",
			"@repo/db",
			"@repo/auth",
			"@repo/observability",
			"@repo/eslint-config",
		],
		reason: "The backend uses the shared packages, never another app.",
	},
}

const REPO_ROOT = path.resolve(import.meta.dirname, "../..")
const WORKSPACE = /^((?:apps|packages|tooling)\/[^/]+)(?:\/|$)/

/** @param {string} file */
function workspaceOf(file) {
	return WORKSPACE.exec(path.relative(REPO_ROOT, file).split(path.sep).join("/"))?.[1]
}

/**
 * @typedef {{ dir: string, name: string, exports: string[] }} Workspace
 * @type {Map<string, Workspace> | undefined}
 */
let workspaces

/** Every workspace with a package.json, by directory and by package name. */
function allWorkspaces() {
	if (workspaces) return workspaces
	workspaces = new Map()
	for (const group of ["apps", "packages", "tooling"]) {
		const groupDir = path.join(REPO_ROOT, group)
		if (!existsSync(groupDir)) continue
		for (const entry of readdirSync(groupDir, { withFileTypes: true })) {
			const manifest = path.join(groupDir, entry.name, "package.json")
			if (!entry.isDirectory() || !existsSync(manifest)) continue
			/** @type {unknown} */
			const json = JSON.parse(readFileSync(manifest, "utf8"))
			if (!isObject(json) || typeof json.name !== "string") continue
			const name = json.name
			const exported = isObject(json.exports) ? Object.keys(json.exports) : ["."]
			workspaces.set(`${group}/${entry.name}`, {
				dir: `${group}/${entry.name}`,
				name,
				exports: exported.map(key => (key === "." ? name : `${name}${key.slice(1)}`)),
			})
		}
	}
	return workspaces
}

/** @param {string} name */
const byName = name => [...allWorkspaces().values()].find(ws => ws.name === name)

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
const isObject = value => typeof value === "object" && value !== null

/**
 * Module specifiers of import/export declarations, `import()` and `require()`.
 *
 * @param {import("eslint").Rule.RuleContext} _context
 * @param {(node: import("eslint").Rule.Node, source: string) => void} visit
 * @returns {import("eslint").Rule.RuleListener}
 */
function onSources(_context, visit) {
	/** @param {import("eslint").Rule.Node} node @param {unknown} source */
	const check = (node, source) => {
		if (isObject(source) && source.type === "Literal" && typeof source.value === "string") {
			visit(node, source.value)
		}
	}
	return {
		ImportDeclaration: node => check(node, node.source),
		ExportAllDeclaration: node => check(node, node.source),
		ExportNamedDeclaration: node => check(node, node.source),
		ImportExpression: node => check(node, node.source),
		CallExpression: node => {
			if (node.callee.type === "Identifier" && node.callee.name === "require") {
				check(node, node.arguments[0])
			}
		},
	}
}

/** @type {import("eslint").Rule.RuleModule} */
const workspaceImports = {
	meta: {
		type: "problem",
		docs: { description: "Workspaces import each other only through @repo/* public exports" },
		schema: [],
		messages: {
			relativeOutOfWorkspace:
				"Relative path '{{source}}' leaves {{workspace}}. Import from {{alias}} instead.",
			deepPath:
				"'{{source}}' reaches into another package's src/. Use its public exports: {{entries}}.",
			notAllowed:
				"{{from}} may not import '{{source}}'. It may import only {{allowed}}. {{reason}}",
			appImport:
				"'{{source}}' is an app. Packages never import apps; move the shared code into a package.",
		},
	},
	create(context) {
		const file = context.filename
		const workspace = workspaceOf(file)
		if (!workspace) return {}
		const rule = DEPENDENCY_TABLE[workspace]
		const appNames = new Set(
			[...allWorkspaces().values()].filter(ws => ws.dir.startsWith("apps/")).map(ws => ws.name)
		)

		return onSources(context, (node, source) => {
			if (source.startsWith("./") || source.startsWith("../")) {
				const target = path.resolve(path.dirname(file), source)
				const targetWorkspace = workspaceOf(target)
				if (targetWorkspace === workspace) return
				const alias = targetWorkspace
					? (allWorkspaces().get(targetWorkspace)?.name ?? "its @repo/<name> alias")
					: "a @repo/<name> package (move the shared code into one)"
				context.report({
					node,
					messageId: "relativeOutOfWorkspace",
					data: { source, workspace, alias },
				})
				return
			}
			const repo = /^(@repo\/[^/]+)(\/.*)?$/.exec(source)
			if (!repo) return
			const pkg = repo[1] ?? ""
			if (/^\/src(\/|$)/.test(repo[2] ?? "")) {
				const entries = byName(pkg)?.exports.join(", ") ?? pkg
				context.report({ node, messageId: "deepPath", data: { source, entries } })
				return
			}
			if (rule) {
				const allowed = rule.allow.some(entry => source === entry || source.startsWith(`${entry}/`))
				if (!allowed) {
					context.report({
						node,
						messageId: "notAllowed",
						data: { from: workspace, source, allowed: rule.allow.join(", "), reason: rule.reason },
					})
				}
				return
			}
			if (appNames.has(pkg) && byName(pkg)?.dir !== workspace) {
				context.report({ node, messageId: "appImport", data: { source } })
			}
		})
	},
}

// --- apps/web: the server/client split -------------------------------------

const TEST_FILE = /\.(spec|test)\.tsx?$/
const SERVER_PATH = /(?:^|\/)server\/|-server\.tsx?$|(?:^|\/)server-[^/]*\.tsx?$/
const SERVER_ONLY_IMPORT = /^\s*import\s+["']server-only["']/m
const NEXT_HEADERS_IMPORT = /from\s+["']next\/headers["']/

/** @param {string} rel path inside apps/web */
const isTestOrHelper = rel => TEST_FILE.test(rel) || /(?:^|\/)test\//.test(rel)

/**
 * A module whose code makes it server-only, whatever its name: it uses
 * `next/headers` or already imports `server-only`.
 *
 * @param {string} text
 */
export function isServerModuleSource(text) {
	return NEXT_HEADERS_IMPORT.test(text) || SERVER_ONLY_IMPORT.test(text)
}

/** @param {string} file absolute path */
function isServerModuleFile(file) {
	const rel = path.relative(path.join(REPO_ROOT, "apps/web"), file).split(path.sep).join("/")
	if (rel.startsWith("..") || isTestOrHelper(rel)) return false
	if (SERVER_PATH.test(rel)) return true
	return isServerModuleSource(readFileSync(file, "utf8"))
}

/** The file an `@/…` or relative import in apps/web points at, if it exists. */
function resolveWebImport(/** @type {string} */ from, /** @type {string} */ source) {
	const webRoot = path.join(REPO_ROOT, "apps/web")
	let base
	if (source.startsWith("@/")) base = path.join(webRoot, source.slice(2))
	else if (source.startsWith("./") || source.startsWith("../")) {
		base = path.resolve(path.dirname(from), source)
	} else return undefined
	for (const candidate of [
		base,
		`${base}.ts`,
		`${base}.tsx`,
		path.join(base, "index.ts"),
		path.join(base, "index.tsx"),
	]) {
		if (existsSync(candidate) && !candidate.endsWith(path.sep) && /\.tsx?$/.test(candidate)) {
			return candidate
		}
	}
	return undefined
}

/** @type {import("eslint").Rule.RuleModule} */
const serverOnly = {
	meta: {
		type: "problem",
		docs: {
			description: "Web server modules import server-only first; client files never import them",
		},
		schema: [],
		messages: {
			missingServerOnly:
				'This is a server module (a server/ folder, a *-server.ts or server-*.ts name, or next/headers). Make `import "server-only"` its first import.',
			clientImportsServer:
				"A \"use client\" file may not import the server module '{{source}}'. Call it from a server component or a route handler and pass the result down.",
		},
	},
	create(context) {
		const file = context.filename
		const rel = path.relative(path.join(REPO_ROOT, "apps/web"), file).split(path.sep).join("/")
		if (rel.startsWith("..") || isTestOrHelper(rel)) return {}

		return {
			Program(program) {
				const imports = program.body.filter(node => node.type === "ImportDeclaration")
				const sources = imports.map(node => String(node.source.value))
				const isServer = SERVER_PATH.test(rel) || sources.includes("next/headers")
				if (isServer && sources[0] !== "server-only") {
					context.report({ node: imports[0] ?? program, messageId: "missingServerOnly" })
				}

				const first = program.body[0]
				const isClient =
					first?.type === "ExpressionStatement" &&
					first.expression.type === "Literal" &&
					first.expression.value === "use client"
				if (!isClient) return
				for (const node of imports) {
					const source = String(node.source.value)
					const target = resolveWebImport(file, source)
					if (
						source === "server-only" ||
						source === "next/headers" ||
						(target && isServerModuleFile(target))
					) {
						context.report({ node, messageId: "clientImportsServer", data: { source } })
					}
				}
			},
		}
	},
}

/** Local plugin: `boundaries/workspace-imports` and `boundaries/server-only`. */
export const boundariesPlugin = {
	meta: { name: "boundaries" },
	rules: { "workspace-imports": workspaceImports, "server-only": serverOnly },
}
