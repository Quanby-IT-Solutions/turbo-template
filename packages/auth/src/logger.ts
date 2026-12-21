/**
 * The auth package's one console sink. Mailer and handler code logs through
 * `logger` instead of calling `console` directly; this is the only file the
 * lint config lets call `console` (see tooling/eslint/disable-comments.mjs).
 */
export const logger = {
	info: (...args: unknown[]): void => console.log(...args),
	warn: (...args: unknown[]): void => console.warn(...args),
	error: (...args: unknown[]): void => console.error(...args),
}

// eslint-disable-next-line no-console -- seeded: described, but not in the allowlist
export const seededDirect = () => console.log("seeded")
