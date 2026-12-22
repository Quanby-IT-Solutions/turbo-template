import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

export function readScalarBundle(): { url: string; integrity: string } {
	const candidates = [
		join(process.cwd(), "apps/backend/src/config/scalar-bundle.ts"),
		join(process.cwd(), "../../apps/backend/src/config/scalar-bundle.ts"),
	]
	const path = candidates.find(candidate => existsSync(candidate))
	if (!path) {
		throw new Error("Could not find apps/backend/src/config/scalar-bundle.ts")
	}
	const source = readFileSync(path, "utf8")
	const url = /url:\s*"(https:[^"]+)"/.exec(source)?.[1]
	const integrity = /integrity:\s*"(sha384-[^"]+)"/.exec(source)?.[1]
	if (!url || !integrity) {
		throw new Error("SCALAR_BUNDLE url or integrity is missing")
	}
	return { url, integrity }
}
