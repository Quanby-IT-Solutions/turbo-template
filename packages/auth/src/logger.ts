/**
 * The auth package's one console sink. Mailer, handler and Better Auth logger
 * code (`auth-logger.ts`) log through `logger` instead of touching `console`;
 * this is the only file the lint config lets call `console` (see
 * tooling/eslint/disable-comments.mjs). `info` writes to `console.log`, the
 * stream the dev mail transport and Better Auth's default logger always used.
 */
export const logger = {
	info: (...args: unknown[]): void => console.log(...args),
	warn: (...args: unknown[]): void => console.warn(...args),
	error: (...args: unknown[]): void => console.error(...args),
}
