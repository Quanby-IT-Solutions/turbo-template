import { defineConfig } from "eslint/config"

import { appConfig, restrictEnvAccess } from "@repo/eslint-config/next"
import { typeSafetyTestAllowlist } from "@repo/eslint-config/type-safety"

/** @type {import("eslint").Linter.Config[]} */
export default defineConfig(
	{
		ignores: [".next/**"],
	},
	appConfig,
	restrictEnvAccess,
	typeSafetyTestAllowlist(import.meta.dirname)
)
