import * as path from "node:path"
import { includeIgnoreFile } from "@eslint/compat"
import prettier from "eslint-config-prettier"
import { defineConfig } from "eslint/config"
import tseslint from "typescript-eslint"

import { boundariesPlugin } from "./boundaries.mjs"
import { namingRule } from "./conventions.mjs"
import { anyGuidance, typeSafetyRules } from "./type-safety.mjs"

/**
 * ESLint config preset for shared packages and libraries
 * Includes: base TypeScript rules and Prettier integration
 */
export const packageConfig = defineConfig(
	// Ignore files not tracked by VCS and any config files
	includeIgnoreFile(path.join(import.meta.dirname, "../../.gitignore")),
	{ ignores: ["**/*.config.*"] },
	{
		files: ["**/*.js", "**/*.mjs", "**/*.ts", "**/*.tsx"],
		languageOptions: {
			parser: tseslint.parser,
			parserOptions: {
				projectService: true,
			},
		},
		plugins: {
			"@typescript-eslint": tseslint.plugin,
		},
		rules: {
			// Base JavaScript rules
			"no-console": "warn",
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
		},
	},
	// Workspace boundaries and dependency direction (tooling/eslint/boundaries.mjs)
	{
		files: ["**/*.ts", "**/*.tsx", "**/*.js", "**/*.mjs"],
		plugins: { boundaries: boundariesPlugin },
		rules: { "boundaries/workspace-imports": "error" },
	},
	// Kebab-case files and folders (conventions.mjs)
	namingRule,
	// `any` in product code: an error that names the fix
	anyGuidance,
	// Prettier (must be last to override conflicting rules)
	prettier
)
