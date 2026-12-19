import { defineConfig } from "eslint/config"

import { apiConfig } from "@repo/eslint-config/nest"
import { typeSafetyTestAllowlist } from "@repo/eslint-config/type-safety"

export default defineConfig(
	{
		ignores: ["eslint.config.mjs", "dist/**", "src/metadata.ts"],
	},
	apiConfig,
	typeSafetyTestAllowlist(import.meta.dirname)
)
