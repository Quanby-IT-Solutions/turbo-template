import { format } from "node:util"

/**
 * Diagnostic output for e2e runs (waits, skips, captured headers). It goes to
 * the Playwright reporter's stdout and stderr, the same streams `console` uses.
 * Use these instead of `console`, which lint rejects as a stray debug line.
 */
export function e2eLog(...parts: unknown[]): void {
	process.stdout.write(`${format(...parts)}\n`)
}

export function e2eWarn(...parts: unknown[]): void {
	process.stderr.write(`${format(...parts)}\n`)
}

export function seededWarning(): void {
	console.log("seeded")
}
