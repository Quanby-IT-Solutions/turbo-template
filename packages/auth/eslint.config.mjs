import { defineConfig } from "eslint/config"

import { packageConfig } from "@repo/eslint-config/pkg"
import { typeSafetyTestAllowlist } from "@repo/eslint-config/type-safety"

export default defineConfig(
	{
		ignores: ["eslint.config.mjs", "dist/**"],
	},
	packageConfig,
	typeSafetyTestAllowlist(import.meta.dirname)
)
