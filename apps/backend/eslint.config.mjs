import { defineConfig } from "eslint/config"

import { apiConfig } from "@quanby-it-solutions/eslint-config/nest"
import { typeSafetyTestAllowlist } from "@quanby-it-solutions/eslint-config/type-safety"

export default defineConfig(
	{
		ignores: ["eslint.config.mjs", "dist/**", "src/metadata.ts"],
	},
	apiConfig,
	typeSafetyTestAllowlist(import.meta.dirname)
)
