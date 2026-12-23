import assert from "node:assert/strict"
import * as path from "node:path"
import { describe, it } from "node:test"
import { RuleTester } from "eslint"
import tseslint from "typescript-eslint"

import { boundariesPlugin, DEPENDENCY_TABLE, isServerModuleSource } from "./boundaries.mjs"

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const ROOT = path.resolve(import.meta.dirname, "../..")
const at = (/** @type {string} */ file) => path.join(ROOT, file)

const ruleTester = new RuleTester({
	languageOptions: { parser: tseslint.parser, ecmaVersion: "latest", sourceType: "module" },
})

void describe("the dependency table", () => {
	void it("is the one source for the rule and its messages", () => {
		assert.deepEqual(DEPENDENCY_TABLE["apps/web"]?.allow, [
			"@repo/contracts",
			"@repo/observability",
			"@quanby-it-solutions/eslint-config",
		])
		assert.ok(DEPENDENCY_TABLE["apps/backend"]?.allow.includes("@repo/db"))
	})
})

// A project built from the template adds its own packages to the table.
ruleTester.run(
	"workspace-imports with a project table",
	boundariesPlugin.rules["workspace-imports"],
	{
		valid: [
			{
				code: 'import { x } from "@repo/billing"',
				filename: at("apps/web/features/a.ts"),
				options: [{ allow: { "apps/web": ["@repo/billing"] } }],
			},
			{
				code: 'import { v1 } from "@repo/contracts"',
				filename: at("apps/web/features/a.ts"),
				options: [{ allow: { "apps/web": ["@repo/billing"] } }],
			},
		],
		invalid: [
			{
				code: 'import { x } from "@repo/billing"',
				filename: at("apps/web/features/a.ts"),
				errors: [{ messageId: "notAllowed" }],
			},
			{
				code: 'import { db } from "@repo/db"',
				filename: at("apps/web/features/a.ts"),
				options: [{ allow: { "apps/web": ["@repo/billing"] } }],
				errors: [{ messageId: "notAllowed" }],
			},
		],
	}
)

ruleTester.run("workspace-imports", boundariesPlugin.rules["workspace-imports"], {
	valid: [
		{ code: 'import { x } from "./local"', filename: at("apps/backend/src/config/a.ts") },
		{ code: 'import { x } from "../src/main"', filename: at("apps/backend/test/a.ts") },
		{ code: 'import { getAuth } from "@repo/auth"', filename: at("apps/backend/src/a.ts") },
		{ code: 'import { db } from "@repo/db/client"', filename: at("apps/backend/src/a.ts") },
		{ code: 'import { v1 } from "@repo/contracts"', filename: at("apps/web/features/a.ts") },
		{ code: 'import { sanitize } from "@repo/observability"', filename: at("apps/web/core/a.ts") },
		{ code: 'import { x } from "@repo/contracts"', filename: at("packages/db/src/a.ts") },
		{ code: 'import { z } from "zod"', filename: at("apps/web/core/a.ts") },
		{ code: 'export { x } from "./local"', filename: at("packages/auth/src/index.ts") },
		{ code: 'jest.mock("./local")', filename: at("apps/backend/src/a.spec.ts") },
		{ code: 'jest.mock("@repo/auth/client-address")', filename: at("apps/backend/src/a.spec.ts") },
		{
			code: 'import { x } from "@repo/auth/client-address"',
			filename: at("apps/backend/src/a.ts"),
		},
	],
	invalid: [
		...[
			'jest.mock("../../../../packages/auth/src/client-address")',
			'jest.requireActual("../../../../packages/auth/src/client-address")',
			'vi.mock("../../../../packages/auth/src/client-address")',
			'require.resolve("../../../../packages/auth/src/client-address")',
			'const x = require("../../../../packages/auth/src/client-address")',
			'import x = require("../../../../packages/auth/src/client-address")',
			'type T = typeof import("../../../../packages/auth/src/client-address")',
			"const m = import(`../../../../packages/auth/src/client-address`)",
			'export { x } from "../../../../packages/auth/src/client-address"',
		].map(code => ({
			code,
			filename: at("apps/backend/src/config/a.spec.ts"),
			errors: [{ messageId: "relativeOutOfWorkspace" }],
		})),
		{
			code: 'import x from ".."',
			filename: at("apps/web/a.ts"),
			errors: [{ messageId: "relativeOutOfWorkspace" }],
		},
		{
			// A subpath the package does not export is as private as src/.
			code: 'import { x } from "@repo/auth/dist/config"',
			filename: at("apps/backend/src/a.ts"),
			errors: [{ messageId: "deepPath" }],
		},
		{
			// The direction is checked first: the web app is told it may not
			// import the backend at all, not to use the backend's exports.
			code: 'import { x } from "@repo/backend/src/main"',
			filename: at("apps/web/a.ts"),
			errors: [{ messageId: "notAllowed" }],
		},
		{
			code: 'import { x } from "../../../packages/auth/src/config"',
			filename: at("apps/web/core/a.ts"),
			errors: [{ messageId: "notAllowed" }],
		},
		{
			code: 'import { x } from "../../../apps/backend/src/main"',
			filename: at("packages/db/src/a.ts"),
			errors: [{ messageId: "appImport" }],
		},
		{
			// An app subpath from a package is still an app import, not a "use its exports".
			code: 'import { x } from "@repo/web/core/lib/utils"',
			filename: at("packages/db/src/a.ts"),
			errors: [{ messageId: "appImport" }],
		},
		{
			code: 'import { AUTH_CLIENT_ADDRESS_HEADER } from "../../../../packages/auth/src/client-address"',
			filename: at("apps/backend/src/config/auth.config.spec.ts"),
			errors: [
				{
					message:
						"Relative path '../../../../packages/auth/src/client-address' leaves apps/backend. Import from @repo/auth instead.",
				},
			],
		},
		{
			code: 'export * from "../../db/src/schema"',
			filename: at("packages/auth/src/index.ts"),
			errors: [
				{
					message:
						"Relative path '../../db/src/schema' leaves packages/auth. Import from @repo/db instead.",
				},
			],
		},
		{
			code: 'const m = await import("../../../apps/backend/src/main")',
			filename: at("apps/web/core/a.ts"),
			errors: [{ messageId: "notAllowed" }],
		},
		{
			code: 'import { x } from "@repo/auth/src/client-address"',
			filename: at("apps/backend/src/a.ts"),
			errors: [{ messageId: "deepPath" }],
		},
		{
			code: 'import { getAuth } from "@repo/auth"',
			filename: at("apps/web/services/a.ts"),
			errors: [{ messageId: "notAllowed" }],
		},
		{
			code: 'import { db } from "@repo/db/client"',
			filename: at("apps/web/features/a.ts"),
			errors: [{ messageId: "notAllowed" }],
		},
		{
			code: 'import { AppModule } from "@repo/backend"',
			filename: at("apps/web/features/a.ts"),
			errors: [{ messageId: "notAllowed" }],
		},
		{
			code: 'import { x } from "@repo/backend"',
			filename: at("packages/contracts/src/a.ts"),
			errors: [{ messageId: "appImport", data: { source: "@repo/backend" } }],
		},
		{
			code: 'import { x } from "../../../apps/web/core/lib/utils"',
			filename: at("packages/db/src/a.ts"),
			errors: [{ messageId: "appImport" }],
		},
	],
})

void describe("workspace-imports messages", () => {
	void it("names the alias, the public entries and the allowed imports", () => {
		const { messages } = boundariesPlugin.rules["workspace-imports"].meta ?? {}
		assert.match(messages?.relativeOutOfWorkspace ?? "", /\{\{alias\}\}/)
		assert.match(messages?.deepPath ?? "", /\{\{entries\}\}/)
		assert.match(messages?.notAllowed ?? "", /\{\{allowed\}\}/)
	})
})

ruleTester.run("server-only", boundariesPlugin.rules["server-only"], {
	valid: [
		{
			code: 'import "server-only"\nimport { headers } from "next/headers"',
			filename: at("apps/web/core/lib/cookie-utils.ts"),
		},
		{
			code: 'import "server-only"\nexport const x = 1',
			filename: at("apps/web/features/dashboard/server/get-access.ts"),
		},
		{ code: "export const x = 1", filename: at("apps/web/core/lib/utils.ts") },
		// Tests and test helpers are not server modules.
		{ code: 'import { x } from "./a"', filename: at("apps/web/features/x/server/a.test.ts") },
		{ code: "export {}", filename: at("apps/web/test/server-only-stub.ts") },
		// A client file importing a client module is fine.
		{
			code: '"use client"\nimport { cn } from "@/core/lib/utils"',
			filename: at("apps/web/core/a.tsx"),
		},
		// Type-only imports are erased; they never reach the client bundle.
		{
			code: '"use client"\nimport type { Access } from "@/features/dashboard/server/get-access"',
			filename: at("apps/web/features/a.tsx"),
		},
		{
			code: '"use client"\nimport { type Access } from "@/features/dashboard/server/get-access"',
			filename: at("apps/web/features/a.tsx"),
		},
		{
			code: '"use client"\ntype T = typeof import("@/core/lib/cookie-utils")',
			filename: at("apps/web/features/a.tsx"),
		},
		// A type import above server-only does not make it any less first.
		{
			code: 'import type { A } from "./b"\nimport "server-only"\nexport const x = 1',
			filename: at("apps/web/features/x/server/a.ts"),
		},
		// A folder that merely ends in "server" is not a server/ folder.
		{ code: "export const x = 1", filename: at("apps/web/core/observer/a.ts") },
		// A server component (no "use client") may import a server module.
		{
			code: 'import { getServerApiUrl } from "@/core/lib/server-utils"',
			filename: at("apps/web/app/page.tsx"),
		},
	],
	invalid: [
		{
			code: 'import { headers } from "next/headers"',
			filename: at("apps/web/core/lib/cookie-utils.ts"),
			errors: [{ messageId: "missingServerOnly" }],
		},
		{
			code: 'import { cache } from "react"\nimport "server-only"',
			filename: at("apps/web/services/better-auth/auth-server.ts"),
			errors: [{ messageId: "missingServerOnly" }],
		},
		{
			code: "export {}",
			filename: at("apps/web/services/orpc/orpc-server.ts"),
			errors: [{ messageId: "missingServerOnly" }],
		},
		{
			code: "export const a = 1",
			filename: at("apps/web/features/x/server-actions.ts"),
			errors: [{ messageId: "missingServerOnly" }],
		},
		{
			code: "export const a = 1",
			filename: at("apps/web/features/x/data-server.mjs"),
			errors: [{ messageId: "missingServerOnly" }],
		},
		{
			code: '"use client"\nexport { getAccess } from "@/features/dashboard/server/get-access"',
			filename: at("apps/web/features/a.tsx"),
			errors: [{ messageId: "clientImportsServer" }],
		},
		{
			code: '"use client"\nconst m = import("@/core/lib/server-utils")',
			filename: at("apps/web/features/a.tsx"),
			errors: [{ messageId: "clientImportsServer" }],
		},
		{
			code: '"use client"\nimport { getServerApiUrl } from "@/core/lib/server-utils"',
			filename: at("apps/web/features/a.tsx"),
			errors: [{ messageId: "clientImportsServer" }],
		},
		{
			code: '"use client"\nimport { getAccess } from "../dashboard/server/get-access"',
			filename: at("apps/web/features/x/a.tsx"),
			errors: [{ messageId: "clientImportsServer" }],
		},
		{
			// A module that uses next/headers is a server module even without the name.
			code: '"use client"\nimport { readCookie } from "@/core/lib/cookie-utils"',
			filename: at("apps/web/features/a.tsx"),
			errors: [{ messageId: "clientImportsServer" }],
		},
	],
})

void describe("the presets switch the rules on in every workspace", () => {
	/** @param {string} workspace @param {string} file */
	async function rulesAt(workspace, file) {
		const { ESLint } = await import("eslint")
		const eslint = new ESLint({
			cwd: at(workspace),
			flags: ["unstable_native_nodejs_ts_config"],
		})
		/** @type {unknown} */
		const config = await eslint.calculateConfigForFile(at(file))
		assert.ok(
			typeof config === "object" &&
				config !== null &&
				"rules" in config &&
				typeof config.rules === "object" &&
				config.rules !== null
		)
		return /** @type {Record<string, unknown>} */ (config.rules)
	}
	/** @param {unknown} entry @returns {unknown} */
	const level = entry => {
		if (!Array.isArray(entry)) return entry
		/** @type {unknown[]} */
		const parts = entry
		return parts[0]
	}

	/** @type {Array<[string, string]>} */
	const cases = [
		["apps/backend", "apps/backend/src/main.ts"],
		["apps/web", "apps/web/core/lib/utils.ts"],
		["packages/db", "packages/db/src/client.ts"],
		["packages/auth", "packages/auth/src/index.ts"],
	]
	for (const [workspace, file] of cases) {
		void it(`${workspace} errors on boundary imports`, async () => {
			const rules = await rulesAt(workspace, file)
			assert.equal(level(rules["boundaries/workspace-imports"]), 2)
		})
	}

	void it("apps/web also enforces the server/client split", async () => {
		const rules = await rulesAt("apps/web", "apps/web/core/lib/utils.ts")
		assert.equal(level(rules["boundaries/server-only"]), 2)
	})
})

void describe("isServerModuleSource", () => {
	void it("treats a module that uses next/headers as a server module, even without server-only", () => {
		assert.equal(isServerModuleSource('import { cookies } from "next/headers"\n'), true)
		assert.equal(isServerModuleSource("import 'next/headers'\n"), false)
		assert.equal(isServerModuleSource('import "server-only"\nexport const a = 1\n'), true)
		assert.equal(isServerModuleSource('import { cn } from "@/core/lib/utils"\n'), false)
	})
})
