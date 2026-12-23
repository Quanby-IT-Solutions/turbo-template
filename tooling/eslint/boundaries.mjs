import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs"
import * as path from "node:path"

import { PROJECT_ROOT } from "./project-root.mjs"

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
		allow: ["@repo/contracts", "@repo/observability", "@quanby-it-solutions/eslint-config"],
		reason:
			"The web app ships to the browser; server-only code (database, auth, the backend) stays in apps/backend. Call the backend's API instead.",
	},
	"apps/backend": {
		allow: [
			"@repo/contracts",
			"@repo/db",
			"@repo/auth",
			"@repo/observability",
			"@quanby-it-solutions/eslint-config",
		],
		reason: "The backend uses the shared packages, never another app.",
	},
}

const REPO_ROOT = PROJECT_ROOT
const WORKSPACE = /^((?:apps|packages|tooling)\/[^/]+)(?:\/|$)/

/** @param {string} file */
function workspaceOf(file) {
	return WORKSPACE.exec(path.relative(REPO_ROOT, realPath(file)).split(path.sep).join("/"))?.[1]
}

/**
 * The real path, so a repo opened through a symlink (macOS /tmp, an editor's
 * link) still maps to its workspace. A path that does not exist yet (an
 * unsaved file, a test fixture) is resolved through its nearest real parent.
 *
 * @param {string} file
 */
function realPath(file) {
	let dir = file
	const rest = []
	while (!existsSync(dir)) {
		const parent = path.dirname(dir)
		if (parent === dir) return file
		rest.unshift(path.basename(dir))
		dir = parent
	}
	return path.join(realpathSync(dir), ...rest)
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
 * The text of a module specifier: a string literal, or a template literal with
 * no `${}` in it.
 *
 * @param {unknown} source
 */
function specifierText(source) {
	if (!isObject(source)) return undefined
	if (source.type === "Literal" && typeof source.value === "string") return source.value
	if (source.type === "TemplateLiteral" && Array.isArray(source.expressions)) {
		/** @type {unknown[]} */
		const expressions = source.expressions
		/** @type {unknown[]} */
		const quasis = Array.isArray(source.quasis) ? source.quasis : []
		const only = quasis[0]
		if (
			expressions.length === 0 &&
			isObject(only) &&
			isObject(only.value) &&
			typeof only.value.cooked === "string"
		) {
			return only.value.cooked
		}
	}
	return undefined
}

/** Test-runner calls that take a module path. */
const MODULE_CALLS = new Set([
	"mock",
	"doMock",
	"unmock",
	"requireActual",
	"requireMock",
	"importActual",
	"importMock",
	"createMockFromModule",
])

/**
 * Every place a module path is written: import/export declarations, `import()`,
 * `require()` and `require.resolve()`, `jest.*`/`vi.*` module calls, and
 * TypeScript's `import x = require()` and `typeof import()`.
 *
 * @param {(node: import("eslint").Rule.Node, source: string) => void} visit
 * @returns {import("eslint").Rule.RuleListener}
 */
function onSources(visit) {
	/** @param {import("eslint").Rule.Node} node @param {unknown} source */
	const check = (node, source) => {
		const text = specifierText(source)
		if (text !== undefined) visit(node, text)
	}
	return {
		ImportDeclaration: node => check(node, node.source),
		ExportAllDeclaration: node => check(node, node.source),
		ExportNamedDeclaration: node => check(node, node.source),
		ImportExpression: node => check(node, node.source),
		CallExpression: node => {
			const callee = node.callee
			if (callee.type === "Identifier" && callee.name === "require") {
				check(node, node.arguments[0])
			} else if (
				callee.type === "MemberExpression" &&
				callee.object.type === "Identifier" &&
				callee.property.type === "Identifier"
			) {
				const owner = callee.object.name
				const method = callee.property.name
				if (
					((owner === "jest" || owner === "vi") && MODULE_CALLS.has(method)) ||
					(owner === "require" && method === "resolve")
				) {
					check(node, node.arguments[0])
				}
			}
		},
		/** @param {import("eslint").Rule.Node} node */
		TSImportEqualsDeclaration: node => {
			const reference = /** @type {unknown} */ (Reflect.get(node, "moduleReference"))
			if (isObject(reference)) check(node, reference.expression)
		},
		/** @param {import("eslint").Rule.Node} node */
		TSImportType: node => {
			const argument = /** @type {unknown} */ (Reflect.get(node, "argument"))
			check(
				node,
				isObject(argument) && argument.type === "TSLiteralType" ? argument.literal : argument
			)
		},
	}
}

const RELATIVE = /^\.\.?(\/|$)/

/** @type {import("eslint").Rule.RuleModule} */
const workspaceImports = {
	meta: {
		type: "problem",
		docs: { description: "Workspaces import each other only through @repo/* public exports" },
		schema: [
			{
				type: "object",
				properties: {
					allow: {
						type: "object",
						additionalProperties: { type: "array", items: { type: "string" } },
					},
				},
				additionalProperties: false,
			},
		],
		messages: {
			relativeOutOfWorkspace:
				"Relative path '{{source}}' leaves {{workspace}}. Import from {{alias}} instead.",
			deepPath: "'{{source}}' is not one of the package's public exports. Use one of: {{entries}}.",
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
		const base = DEPENDENCY_TABLE[workspace]
		// Options extend the table; they never remove what it already allows.
		/** @type {unknown} */
		const raw = context.options[0]
		const options = /** @type {{ allow?: Record<string, string[]> } | undefined} */ (raw)
		const extra = options?.allow?.[workspace] ?? []
		const rule = base && { ...base, allow: [...base.allow, ...extra] }
		const isApp = (/** @type {string | undefined} */ dir) => Boolean(dir?.startsWith("apps/"))
		const allowedByRule = (/** @type {string} */ source) =>
			!rule || rule.allow.some(entry => source === entry || source.startsWith(`${entry}/`))

		/** @param {import("eslint").Rule.Node} node @param {string} source */
		const notAllowed = (node, source) =>
			context.report({
				node,
				messageId: "notAllowed",
				data: {
					from: workspace,
					source,
					allowed: rule ? rule.allow.join(", ") : "",
					reason: rule ? rule.reason : "",
				},
			})

		return onSources((node, source) => {
			if (RELATIVE.test(source)) {
				const targetDir = workspaceOf(path.resolve(path.dirname(file), source))
				if (targetDir === workspace) return
				const target = targetDir ? allWorkspaces().get(targetDir) : undefined
				// Check the direction first, so the message never suggests an
				// import that is itself forbidden.
				if (target && rule && !allowedByRule(target.name)) return notAllowed(node, source)
				if (target && !rule && isApp(target.dir)) {
					context.report({ node, messageId: "appImport", data: { source } })
					return
				}
				const alias = target?.name ?? "a @repo/<name> package (move the shared code into one)"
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
			const target = byName(pkg)
			if (!allowedByRule(source)) return notAllowed(node, source)
			// An app, at any subpath, is never a package's dependency.
			if (!rule && target && isApp(target.dir) && target.dir !== workspace) {
				context.report({ node, messageId: "appImport", data: { source } })
				return
			}
			if (repo[2] && target && !target.exports.includes(source)) {
				context.report({
					node,
					messageId: "deepPath",
					data: { source, entries: target.exports.join(", ") },
				})
			}
		})
	},
}

// --- apps/web: the server/client split -------------------------------------

const CODE = "\\.[cm]?[jt]sx?$"
const TEST_FILE = new RegExp(`\\.(spec|test)${CODE}`)
const SERVER_PATH = new RegExp(`(?:^|/)server/|-server${CODE}|(?:^|/)server-[^/]*${CODE}`)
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

/** @type {Map<string, boolean>} */
const serverModuleCache = new Map()

/** @param {string} file absolute path */
function isServerModuleFile(file) {
	const cached = serverModuleCache.get(file)
	if (cached !== undefined) return cached
	const rel = path.relative(path.join(REPO_ROOT, "apps/web"), file).split(path.sep).join("/")
	const result =
		!rel.startsWith("..") &&
		!isTestOrHelper(rel) &&
		(SERVER_PATH.test(rel) || isServerModuleSource(readFileSync(file, "utf8")))
	serverModuleCache.set(file, result)
	return result
}

/** The file an `@/…` or relative import in apps/web points at, if it exists. */
function resolveWebImport(/** @type {string} */ from, /** @type {string} */ source) {
	const webRoot = path.join(REPO_ROOT, "apps/web")
	let base
	if (source.startsWith("@/")) base = path.join(webRoot, source.slice(2))
	else if (RELATIVE.test(source)) base = path.resolve(path.dirname(from), source)
	else return undefined
	for (const candidate of [
		base,
		`${base}.ts`,
		`${base}.tsx`,
		path.join(base, "index.ts"),
		path.join(base, "index.tsx"),
	]) {
		if (existsSync(candidate) && /\.tsx?$/.test(candidate)) return candidate
	}
	return undefined
}

/**
 * A type-only import is erased at build time, so it never reaches a bundle.
 *
 * @param {unknown} node
 */
function isTypeOnly(node) {
	if (!isObject(node)) return false
	if (node.importKind === "type" || node.exportKind === "type") return true
	if (!Array.isArray(node.specifiers)) return false
	/** @type {unknown[]} */
	const specifiers = node.specifiers
	return (
		specifiers.length > 0 &&
		specifiers.every(s => isObject(s) && (s.importKind === "type" || s.exportKind === "type"))
	)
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
		let isClient = false

		return {
			Program(program) {
				const imports = program.body.filter(
					node => node.type === "ImportDeclaration" && !isTypeOnly(node)
				)
				const sources = imports.map(node =>
					node.type === "ImportDeclaration" ? String(node.source.value) : ""
				)
				const isServer = SERVER_PATH.test(rel) || sources.includes("next/headers")
				if (isServer && sources[0] !== "server-only") {
					context.report({ node: imports[0] ?? program, messageId: "missingServerOnly" })
				}
				const first = program.body[0]
				isClient =
					first?.type === "ExpressionStatement" &&
					first.expression.type === "Literal" &&
					first.expression.value === "use client"
			},
			...onSources((node, source) => {
				// Type-level references (`import type`, `typeof import()`) are erased.
				const kind = /** @type {unknown} */ (Reflect.get(node, "type"))
				if (!isClient || isTypeOnly(node) || kind === "TSImportType") return
				const target = resolveWebImport(file, source)
				if (
					source === "server-only" ||
					source === "next/headers" ||
					(target && isServerModuleFile(target))
				) {
					context.report({ node, messageId: "clientImportsServer", data: { source } })
				}
			}),
		}
	},
}

/** Local plugin: `boundaries/workspace-imports` and `boundaries/server-only`. */
export const boundariesPlugin = {
	meta: { name: "boundaries" },
	rules: { "workspace-imports": workspaceImports, "server-only": serverOnly },
}
