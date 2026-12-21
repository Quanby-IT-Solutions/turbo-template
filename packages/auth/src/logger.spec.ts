import { afterEach, describe, expect, it, vi } from "vitest"

import { logger } from "./logger"

afterEach(() => vi.restoreAllMocks())

describe("logger", () => {
	it("info writes to console.log, which the dev mail transport has always used", () => {
		const spy = vi.spyOn(console, "log").mockImplementation(() => {})
		logger.info("[mailer] message")
		expect(spy).toHaveBeenCalledWith("[mailer] message")
	})

	it.each(["warn", "error"] as const)("%s writes to the matching console method", level => {
		const spy = vi.spyOn(console, level).mockImplementation(() => {})
		logger[level]("[mailer] failed:", new Error("x"))
		expect(spy).toHaveBeenCalledWith("[mailer] failed:", expect.any(Error))
	})
})
