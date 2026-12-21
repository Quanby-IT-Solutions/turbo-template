import { afterEach, describe, expect, it, vi } from "vitest"

import { logger } from "./logger"

afterEach(() => vi.restoreAllMocks())

describe("logger", () => {
	it.each(["info", "warn", "error"] as const)("%s writes to the matching console method", level => {
		const spy = vi.spyOn(console, level).mockImplementation(() => {})
		logger[level]("[x] message", { detail: 1 })
		expect(spy).toHaveBeenCalledWith("[x] message", { detail: 1 })
	})
})
