import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useRateLimitCountdown } from "./use-rate-limit-countdown"

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const tick = (ms: number) =>
	act(() => {
		vi.advanceTimersByTime(ms)
	})

describe("useRateLimitCountdown", () => {
	it("is inactive without a retry window", () => {
		const { result } = renderHook(() => useRateLimitCountdown(null))
		expect(result.current).toEqual({ secondsLeft: null, isActive: false })
		expect(vi.getTimerCount()).toBe(0)
	})

	it("counts down once a second and stops its timer at zero", () => {
		const { result } = renderHook(() => useRateLimitCountdown(3))
		expect(result.current).toEqual({ secondsLeft: 3, isActive: true })
		tick(1000)
		expect(result.current.secondsLeft).toBe(2)
		tick(2000)
		expect(result.current).toEqual({ secondsLeft: 0, isActive: false })
		expect(vi.getTimerCount()).toBe(0)
	})

	it("clears its timer on unmount", () => {
		const { unmount } = renderHook(() => useRateLimitCountdown(10))
		expect(vi.getTimerCount()).toBe(1)
		unmount()
		expect(vi.getTimerCount()).toBe(0)
	})

	it("restarts from a new retry window", () => {
		const { result, rerender } = renderHook(({ s }) => useRateLimitCountdown(s), {
			initialProps: { s: 5 as number | null },
		})
		tick(2000)
		expect(result.current.secondsLeft).toBe(3)
		rerender({ s: 8 })
		expect(result.current.secondsLeft).toBe(8)
		expect(vi.getTimerCount()).toBe(1)
	})
})
