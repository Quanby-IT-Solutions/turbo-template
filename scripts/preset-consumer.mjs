#!/usr/bin/env node
/**
 * Packs the three presets, installs the tarballs into a new project outside this
 * repository and runs them there, the way a downstream project would.
 *
 *   node scripts/preset-consumer.mjs              # this checkout, packed
 *   node scripts/preset-consumer.mjs --published  # these versions, from the registry
 *
 * `--published` needs NODE_AUTH_TOKEN with read access to the packages.
 *
 * Needs `pnpm install` here first, and the npm registry for the new project.
 */
import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const SCOPE = "@quanby-it-solutions"
const temp = mkdtempSync(join(tmpdir(), "preset-consumer-"))
const project = join(temp, "project")

const manifest = (/** @type {string} */ path) => JSON.parse(readFileSync(path, "utf8"))

/** @param {string} path @param {unknown} content */
function write(path, content) {
	const file = join(project, path)
	mkdirSync(dirname(file), { recursive: true })
	writeFileSync(file, typeof content === "string" ? content : JSON.stringify(content, null, "\t"))
}

/** @param {string} cwd @param {string[]} args */
function lint(cwd, args) {
	const result = spawnSync("pnpm", ["exec", "eslint", "--format", "json", ...args], {
		cwd: join(project, cwd),
		encoding: "utf8",
	})
	assert.ok(result.stdout.startsWith("["), `eslint did not run in ${cwd}:\n${result.stderr}`)
	/** @type {Array<{ filePath: string, messages: Array<{ ruleId: string | null, severity: number, message: string }> }>} */
	const files = JSON.parse(result.stdout)
	return files.flatMap(file =>
		file.messages
			.filter(message => message.severity === 2)
			.map(message => `${file.filePath.slice(file.filePath.indexOf(cwd))} ${message.ruleId}`)
	)
}

/** Packs the three presets and returns a `file:` specifier for each. */
function pack() {
	const tarballs = join(temp, "tarballs")
	mkdirSync(tarballs)
	for (const folder of ["eslint", "prettier", "typescript"]) {
		execFileSync("pnpm", ["pack", "--pack-destination", tarballs], {
			cwd: join(root, "tooling", folder),
			stdio: "ignore",
		})
	}
	for (const file of readdirSync(tarballs)) {
		const listed = execFileSync("tar", ["-tzf", join(tarballs, file)], { encoding: "utf8" })
		assert.doesNotMatch(listed, /\.test\.|allowlist|released-rules|release-rules/, file)
	}
	const tarball = (/** @type {string} */ name) => {
		const file = readdirSync(tarballs).find(f => f.startsWith(`quanby-it-solutions-${name}-`))
		assert.ok(file, `no tarball for ${name}`)
		return `file:${join(tarballs, file)}`
	}
	return {
		[`${SCOPE}/eslint-config`]: tarball("eslint-config"),
		[`${SCOPE}/prettier-config`]: tarball("prettier-config"),
		[`${SCOPE}/tsconfig`]: tarball("tsconfig"),
	}
}

try {
	const published = process.argv.includes("--published")
	const version = (/** @type {string} */ folder) =>
		manifest(join(root, "tooling", folder, "package.json")).version

	/** The three presets, as dependency specifiers for the new project. */
	const presets = published
		? {
				[`${SCOPE}/eslint-config`]: version("eslint"),
				[`${SCOPE}/prettier-config`]: version("prettier"),
				[`${SCOPE}/tsconfig`]: version("typescript"),
			}
		: pack()
	const here = manifest(join(root, "package.json"))
	const tooling = {
		...presets,
		eslint: "^9.39.2",
		prettier: "^3.7.4",
		typescript: "^5.9.3",
	}
	write("package.json", {
		name: "consumer",
		private: true,
		type: "module",
		packageManager: here.packageManager,
		devDependencies: tooling,
		pnpm: { overrides: presets },
		prettier: `${SCOPE}/prettier-config`,
	})
	if (published) {
		write(
			".npmrc",
			`${SCOPE}:registry=https://npm.pkg.github.com\n//npm.pkg.github.com/:_authToken=\${NODE_AUTH_TOKEN}\n`
		)
	}
	write("pnpm-workspace.yaml", "packages:\n  - apps/*\n  - packages/*\n")
	write(".gitignore", "node_modules/\nignored/\n")

	for (const [dir, preset, config] of [
		["apps/web", "next", "appConfig"],
		["apps/backend", "nest", "apiConfig"],
		["packages/util", "pkg", "packageConfig"],
	]) {
		write(`${dir}/package.json`, {
			name: `@repo/${dir.split("/")[1]}`,
			private: true,
			type: "module",
			devDependencies: {
				...tooling,
				...(preset === "next" && { "react": "^19.2.0", "@types/react": "^19.2.0" }),
			},
		})
		write(
			`${dir}/eslint.config.mjs`,
			`import { defineConfig } from "eslint/config"\n\nimport { ${config} } from "${SCOPE}/eslint-config/${preset}"\n\nexport default defineConfig(${config})\n`
		)
		write(`${dir}/tsconfig.json`, {
			extends: `${SCOPE}/tsconfig/${preset === "next" ? "next.json" : preset === "nest" ? "nest.json" : "pkg"}`,
			include: ["**/*.ts", "**/*.tsx"],
		})
		write(`${dir}/src/good-file.ts`, "export const answer: number = 42\n")
	}
	write("apps/web/src/a-view.tsx", "export function AView() {\n\treturn <p>ok</p>\n}\n")
	write("packages/util/src/BadName.ts", "export const value: any = 1\n")
	write(
		"apps/web/src/crosses.ts",
		'import { answer } from "../../backend/src/good-file"\n\nexport const copy = answer\n'
	)
	write("packages/util/ignored/skipped.ts", "export const skipped: any = 1\n")

	execFileSync("pnpm", ["install"], { cwd: project, stdio: "inherit" })

	const util = lint("packages/util", ["."])
	assert.deepEqual(util.sort(), [
		"packages/util/src/BadName.ts @typescript-eslint/no-explicit-any",
		"packages/util/src/BadName.ts conventions/kebab-case-path",
		"packages/util/src/BadName.ts no-restricted-syntax",
	])
	// The upgrade note's way out: record today's violations, fail only new ones.
	lint("packages/util", ["--suppress-all", "."])
	execFileSync("pnpm", ["exec", "prettier", "--write", "packages/util/eslint-suppressions.json"], {
		cwd: project,
		stdio: "ignore",
	})
	execFileSync("pnpm", ["exec", "prettier", "--check", "packages/util/eslint-suppressions.json"], {
		cwd: project,
		stdio: "inherit",
	})
	assert.deepEqual(lint("packages/util", ["."]), [])
	write("packages/util/src/added.ts", "export const added: any = 1\n")
	assert.ok(lint("packages/util", ["."]).length > 0, "a new violation passed")
	rmSync(join(project, "packages/util/src/added.ts"))

	const web = lint("apps/web", ["."])
	assert.deepEqual(web, ["apps/web/src/crosses.ts boundaries/workspace-imports"])
	assert.deepEqual(lint("apps/backend", ["."]), [])

	for (const dir of ["apps/web", "apps/backend", "packages/util"]) {
		execFileSync("pnpm", ["exec", "tsc", "--noEmit", "-p", "tsconfig.json"], {
			cwd: join(project, dir),
			stdio: "inherit",
		})
	}
	const prettier = (/** @type {string[]} */ args) =>
		spawnSync("pnpm", ["exec", "prettier", "--check", ...args], {
			cwd: project,
			encoding: "utf8",
		})
	const tidy = prettier(["apps/**/*.ts", "packages/**/*.ts"])
	assert.equal(tidy.status, 0, tidy.stdout + tidy.stderr)
	// Only the preset's import-sorting plugin objects to this order.
	write(
		"packages/util/src/order.ts",
		'import b from "../b"\nimport a from "node:path"\n\nexport const both = [a, b]\n'
	)
	assert.equal(prettier(["packages/util/src/order.ts"]).status, 1, "import sorting did not load")
	console.log(
		`ok: the ${published ? "published" : "packed"} presets install and run in a new project`
	)
} finally {
	rmSync(temp, { recursive: true, force: true })
}
