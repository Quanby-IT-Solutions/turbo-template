/**
 * The web app's one console sink. Product code logs through `logger` instead
 * of calling `console` directly; this is the only file the lint config lets
 * call `console` (see tooling/eslint/disable-comments.mjs), so a new log line
 * needs no `eslint-disable`.
 */
export const logger = {
	info: (...args: unknown[]): void => console.info(...args),
	warn: (...args: unknown[]): void => console.warn(...args),
	error: (...args: unknown[]): void => console.error(...args),
}
