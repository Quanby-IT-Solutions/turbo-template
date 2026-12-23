import { defineConfig } from "eslint/config"

import { packageConfig } from "@quanby-it-solutions/eslint-config/pkg"
import { typeSafetyTestAllowlist } from "@quanby-it-solutions/eslint-config/type-safety"

export default defineConfig(
	{
		ignores: ["eslint.config.mjs", "dist/**"],
	},
	packageConfig,
	typeSafetyTestAllowlist(import.meta.dirname)
)
