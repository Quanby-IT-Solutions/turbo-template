import { renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useTimeout } from "./use-timeout"

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe("useTimeout", () => {
	it("calls back once after the delay", () => {
		const callback = vi.fn()
		renderHook(() => useTimeout(callback, 3000))
		vi.advanceTimersByTime(2999)
		expect(callback).not.toHaveBeenCalled()
		vi.advanceTimersByTime(1)
		expect(callback).toHaveBeenCalledTimes(1)
	})

	it("clears the timer on unmount", () => {
		const callback = vi.fn()
		const { unmount } = renderHook(() => useTimeout(callback, 3000))
		unmount()
		expect(vi.getTimerCount()).toBe(0)
		vi.advanceTimersByTime(3000)
		expect(callback).not.toHaveBeenCalled()
	})

	it("does nothing while the delay is null, and restarts when it changes", () => {
		const callback = vi.fn()
		const { rerender } = renderHook(({ ms }) => useTimeout(callback, ms), {
			initialProps: { ms: null as number | null },
		})
		vi.advanceTimersByTime(10000)
		expect(callback).not.toHaveBeenCalled()
		rerender({ ms: 1000 })
		vi.advanceTimersByTime(500)
		rerender({ ms: 2000 })
		vi.advanceTimersByTime(1500)
		expect(callback).not.toHaveBeenCalled()
		vi.advanceTimersByTime(500)
		expect(callback).toHaveBeenCalledTimes(1)
	})

	it("clears a pending timer when the delay becomes null", () => {
		const callback = vi.fn()
		const { rerender } = renderHook(({ ms }) => useTimeout(callback, ms), {
			initialProps: { ms: 1000 as number | null },
		})
		vi.advanceTimersByTime(500)
		rerender({ ms: null })
		expect(vi.getTimerCount()).toBe(0)
		vi.advanceTimersByTime(1000)
		expect(callback).not.toHaveBeenCalled()
	})

	it("calls the latest callback without restarting the timer", () => {
		const first = vi.fn()
		const second = vi.fn()
		const { rerender } = renderHook(({ fn }) => useTimeout(fn, 1000), {
			initialProps: { fn: first },
		})
		vi.advanceTimersByTime(600)
		rerender({ fn: second })
		vi.advanceTimersByTime(400)
		expect(first).not.toHaveBeenCalled()
		expect(second).toHaveBeenCalledTimes(1)
	})

	it("refuses a zero delay", () => {
		expect(() => renderHook(() => useTimeout(() => undefined, 0))).toThrow(/ordering/)
	})
})
