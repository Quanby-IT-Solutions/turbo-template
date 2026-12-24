import { defineConfig } from "eslint/config"

import { appConfig, restrictEnvAccess } from "@quanby-it-solutions/eslint-config/next"
import { typeSafetyTestAllowlist } from "@quanby-it-solutions/eslint-config/type-safety"

/** @type {import("eslint").Linter.Config[]} */
export default defineConfig(
	{
		ignores: [".next/**"],
	},
	appConfig,
	restrictEnvAccess,
	typeSafetyTestAllowlist(import.meta.dirname)
)
