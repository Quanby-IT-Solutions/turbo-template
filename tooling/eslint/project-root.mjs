import { existsSync } from "node:fs"
import * as path from "node:path"

/**
 * The root of the project being linted: the nearest folder with a
 * `pnpm-workspace.yaml`. The presets are installed under `node_modules` in a
 * project that depends on them, so their own location says nothing about it.
 *
 * @param {string} [from] where to start; ESLint runs in the workspace it lints
 */
export function findProjectRoot(from = process.cwd()) {
	let dir = from
	while (!existsSync(path.join(dir, "pnpm-workspace.yaml"))) {
		const parent = path.dirname(dir)
		if (parent === dir) return from
		dir = parent
	}
	return dir
}

export const PROJECT_ROOT = findProjectRoot()
