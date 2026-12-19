/**
 * Every backend route handler states who may call it with exactly one access
 * marker. The handler's own marker wins; otherwise the controller's applies
 * (the same method-over-class order `RbacGuard` and `SessionAuthGuard` use).
 * `RbacGuard` denies an unmarked route at runtime; this rule stops it at lint.
 */

export const ACCESS_MARKER_OPTIONS =
	'@RequirePermissions("resource:action"), @Authenticated(), @OptionalAuth() or @AllowAnonymous()'

const MARKERS = new Set(["RequirePermissions", "Authenticated", "OptionalAuth", "AllowAnonymous"])
const ROUTE_DECORATORS = new Set([
	"Implement",
	"Get",
	"Post",
	"Put",
	"Patch",
	"Delete",
	"Head",
	"Options",
	"All",
])

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
const isObject = value => typeof value === "object" && value !== null

/**
 * @param {unknown} node
 * @param {string} type
 * @returns {node is Record<string, unknown>}
 */
const isType = (node, type) => isObject(node) && node.type === type

/**
 * @param {unknown} node
 * @returns {unknown[]}
 */
function listOf(node) {
	if (!Array.isArray(node)) return []
	/** @type {unknown[]} */
	const items = node
	return items
}

/** @param {unknown} node */
const identifierName = node =>
	isType(node, "Identifier") && typeof node.name === "string" ? node.name : undefined

/** @type {import("eslint").Rule.RuleModule} */
const requireAccessMarker = {
	meta: {
		type: "problem",
		docs: {
			description:
				"Require exactly one access marker on every route handler (method over controller)",
		},
		schema: [],
		messages: {
			missing: `Route handler '{{name}}' has no access marker. Add exactly one of ${ACCESS_MARKER_OPTIONS}.`,
			multiple: `Route handler '{{name}}' has {{count}} access markers. Keep exactly one of ${ACCESS_MARKER_OPTIONS}.`,
			emptyPermissions:
				"@RequirePermissions() on '{{name}}' names no permission. Pass a \"resource:action\" key, or use @Authenticated() for any signed-in user.",
		},
	},
	create(context) {
		/**
		 * Local name -> imported name, so `import { AllowAnonymous as Open }` still counts.
		 *
		 * @type {Map<string, string>}
		 */
		const importedAs = new Map()

		/** @param {unknown} decorator */
		function decoratorName(decorator) {
			if (!isObject(decorator)) return undefined
			const expression = decorator.expression
			const callee = isType(expression, "CallExpression") ? expression.callee : expression
			const local = identifierName(callee)
			return local === undefined ? undefined : (importedAs.get(local) ?? local)
		}

		/**
		 * True when the permissions marker visibly names no usable key: no
		 * arguments, an empty string, or a spread of an empty array. Keys built at
		 * runtime are checked by RbacGuard, which denies an unusable one.
		 *
		 * @param {unknown} decorator
		 */
		function namesNoPermission(decorator) {
			if (!isObject(decorator) || !isType(decorator.expression, "CallExpression")) return true
			const args = listOf(decorator.expression.arguments)
			if (args.length === 0) return true
			return args.some(
				arg =>
					(isType(arg, "Literal") && arg.value === "") ||
					(isType(arg, "SpreadElement") &&
						isType(arg.argument, "ArrayExpression") &&
						listOf(arg.argument.elements).length === 0)
			)
		}

		/** @param {unknown} node */
		const markersOf = node =>
			isObject(node)
				? listOf(node.decorators).filter(decorator => MARKERS.has(decoratorName(decorator) ?? ""))
				: []

		/** @param {unknown} classNode */
		function checkClass(classNode) {
			if (!isObject(classNode) || !isObject(classNode.body)) return
			const classMarkers = markersOf(classNode)
			for (const member of listOf(classNode.body.body)) {
				if (!isType(member, "MethodDefinition")) continue
				const isRoute = listOf(member.decorators).some(decorator =>
					ROUTE_DECORATORS.has(decoratorName(decorator) ?? "")
				)
				if (!isRoute) continue

				const name = identifierName(member.key) ?? "(computed)"
				const own = markersOf(member)
				const effective = own.length > 0 ? own : classMarkers
				/** @type {import("eslint").Rule.Node} */
				// @ts-expect-error -- a TS-ESTree MethodDefinition is a valid report target
				const target = member.key
				if (effective.length === 0) {
					context.report({ node: target, messageId: "missing", data: { name } })
				} else if (effective.length > 1) {
					context.report({
						node: target,
						messageId: "multiple",
						data: { name, count: String(effective.length) },
					})
				} else if (
					decoratorName(effective[0]) === "RequirePermissions" &&
					namesNoPermission(effective[0])
				) {
					context.report({ node: target, messageId: "emptyPermissions", data: { name } })
				}
			}
		}

		return {
			ImportSpecifier(node) {
				const imported = isObject(node.imported)
					? (identifierName(node.imported) ??
						(typeof node.imported.value === "string" ? node.imported.value : undefined))
					: undefined
				if (imported) importedAs.set(node.local.name, imported)
			},
			ClassDeclaration: checkClass,
			ClassExpression: checkClass,
		}
	},
}

/** Local plugin: `access-marker/require-access-marker`. */
export const accessMarkerPlugin = {
	meta: { name: "access-marker" },
	rules: { "require-access-marker": requireAccessMarker },
}

/** The library's own role and permission decorators: a second permission system. */
const LIBRARY_PERMISSION_DECORATORS = [
	"Roles",
	"OrgRoles",
	"UserHasPermission",
	"MemberHasPermission",
]

/**
 * Bans the library's parallel permission system and the marker aliases, so
 * every route uses the one permission system and one name per marker.
 *
 * @type {import("eslint").Linter.RuleEntry}
 */
export const bannedAuthDecorators = [
	"error",
	{
		paths: [
			{
				name: "@thallesp/nestjs-better-auth",
				importNames: LIBRARY_PERMISSION_DECORATORS,
				message:
					'This app has one permission system. Use @RequirePermissions("resource:action") from @/shared/decorators/require-permissions.decorator.',
			},
			{
				name: "@thallesp/nestjs-better-auth",
				importNames: ["Public"],
				message:
					'Public is a deprecated alias. Use @AllowAnonymous() for anonymous routes, or @RequirePermissions("resource:action") for protected ones.',
			},
			{
				name: "@thallesp/nestjs-better-auth",
				importNames: ["Optional"],
				message:
					'Optional is an alias. Use @OptionalAuth() for routes open to anonymous callers, or @RequirePermissions("resource:action") for protected ones.',
			},
		],
	},
]
