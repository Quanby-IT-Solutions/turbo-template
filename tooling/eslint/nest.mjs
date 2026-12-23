import * as path from "node:path"
import { includeIgnoreFile } from "@eslint/compat"
import prettier from "eslint-config-prettier"
import { defineConfig } from "eslint/config"
import globals from "globals"
import tseslint from "typescript-eslint"

import { accessMarkerPlugin, bannedAuthDecorators } from "./access-marker.mjs"
import { appFileStructure } from "./app-structure.mjs"
import { boundariesPlugin } from "./boundaries.mjs"
import { rawRouteBan, routeReExportBan } from "./contract-first.mjs"
import { namingRule } from "./conventions.mjs"
import { eslintCommentRules } from "./disable-comments.mjs"
import { backendEnvAccess, withProcessEnvImportBan } from "./env-access.mjs"
import { PROJECT_ROOT } from "./project-root.mjs"
import { anyGuidance, typeSafetyRules } from "./type-safety.mjs"

/**
 * ESLint config preset for Node.js backend services
 * Includes: base TypeScript rules, Node.js globals, and Prettier integration
 */
export const apiConfig = defineConfig(
	// Ignore files not tracked by VCS and any config files
	includeIgnoreFile(path.join(PROJECT_ROOT, ".gitignore")),
	{ ignores: ["**/*.config.*"] },
	{
		files: ["**/*.js", "**/*.ts", "**/*.tsx", "**/*.mjs"],
		languageOptions: {
			parser: tseslint.parser,
			parserOptions: {
				projectService: true,
			},
			globals: {
				...globals.node,
				...globals.jest,
			},
		},
		plugins: {
			"@typescript-eslint": tseslint.plugin,
		},
		rules: {
			// Base JavaScript rules
			"no-console": "off", // Console is fine in Node.js
			"eqeqeq": ["error", "always"],
			"curly": ["error", "all"],
			"prefer-const": "error",
			"no-var": "error",
			"object-shorthand": "error",
			"prefer-template": "error",
			"no-unreachable": "warn",
			"no-duplicate-imports": "error",
			"no-unused-expressions": "error",
			"no-return-await": "error",
			"no-eval": "error",
			"no-implied-eval": "error",
			"no-new-func": "error",
			"no-script-url": "error",

			// TypeScript-specific rules
			"@typescript-eslint/array-type": "off",
			"@typescript-eslint/consistent-type-definitions": "off",
			"@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
			"@typescript-eslint/require-await": "off",
			...typeSafetyRules,

			// One permission system: the library's role and permission decorators
			// and the marker aliases are banned in every file this preset lints
			// (backend `src/**`, unit specs included).
			// Plus: no importing `env` from node:process (env-access.mjs).
			"no-restricted-imports": withProcessEnvImportBan(bannedAuthDecorators),
		},
	},
	// Every app route states who may call it. Spec files are left out: their
	// throwaway controllers are not app routes, unit Jest cannot load the auth
	// library's ESM markers, and the route-enumeration e2e test checks every
	// route the app really registers.
	{
		files: ["**/*.ts"],
		ignores: ["**/*.spec.ts", "**/*.e2e-spec.ts", "**/*.test.ts"],
		plugins: { "access-marker": accessMarkerPlugin },
		rules: { "access-marker/require-access-marker": "error" },
	},
	// Workspace boundaries and dependency direction (tooling/eslint/boundaries.mjs)
	{
		files: ["**/*.ts", "**/*.tsx", "**/*.js", "**/*.mjs"],
		plugins: { boundaries: boundariesPlugin },
		rules: { "boundaries/workspace-imports": "error" },
	},
	// Feature modules implement contract routes, never raw Nest routes (contract-first.mjs)
	rawRouteBan,
	routeReExportBan,
	// No barrel or type-only files in apps (app-structure.mjs)
	appFileStructure,
	// Kebab-case files and folders (conventions.mjs)
	namingRule,
	// process.env only through the validated config (env-access.mjs)
	backendEnvAccess,
	// Lint escapes are rare, explained and counted (disable-comments.mjs)
	eslintCommentRules,
	// `any` in product code: an error that names the fix
	anyGuidance,
	// Prettier (must be last to override conflicting rules)
	prettier
)
