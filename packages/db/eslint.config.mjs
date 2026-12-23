import { defineConfig } from "eslint/config"

import { packageConfig } from "@quanby-it-solutions/eslint-config/pkg"

export default defineConfig(
	{
		ignores: ["eslint.config.mjs", "dist/**", "drizzle/**"],
	},
	packageConfig
)
