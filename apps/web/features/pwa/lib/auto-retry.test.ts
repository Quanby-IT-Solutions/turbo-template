import { describe, expect, it, vi } from "vitest"

import { createAutoRetry } from "./auto-retry"

describe("createAutoRetry", () => {
	it("does not retry on online reports before offline has been seen", () => {
		const retry = vi.fn()
		const listener = createAutoRetry(retry)
		listener(true)
		listener(true)
		expect(retry).not.toHaveBeenCalled()
	})

	it("retries once on the first online report after offline", () => {
		const retry = vi.fn()
		const listener = createAutoRetry(retry)
		listener(false)
		listener(true)
		expect(retry).toHaveBeenCalledTimes(1)
	})

	it("never retries a second time, even after another offline spell", () => {
		const retry = vi.fn()
		const listener = createAutoRetry(retry)
		listener(false)
		listener(true)
		listener(false)
		listener(true)
		expect(retry).toHaveBeenCalledTimes(1)
	})
})
