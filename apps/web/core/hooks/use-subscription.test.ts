import { createElement, StrictMode, type ReactNode } from "react"
import { renderHook } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { useSubscription } from "./use-subscription"

describe("useSubscription", () => {
	it("subscribes once after mount and cleans up on unmount", () => {
		const unsubscribe = vi.fn()
		const subscribe = vi.fn(() => unsubscribe)
		const { rerender, unmount } = renderHook(() => useSubscription(subscribe))
		expect(subscribe).toHaveBeenCalledTimes(1)
		rerender()
		rerender()
		expect(subscribe).toHaveBeenCalledTimes(1)
		expect(unsubscribe).not.toHaveBeenCalled()
		unmount()
		expect(unsubscribe).toHaveBeenCalledTimes(1)
	})

	it("does not resubscribe when a new function is passed on re-render", () => {
		const first = vi.fn()
		const second = vi.fn()
		const { rerender } = renderHook(({ fn }) => useSubscription(fn), {
			initialProps: { fn: first },
		})
		rerender({ fn: second })
		expect(first).toHaveBeenCalledTimes(1)
		expect(second).not.toHaveBeenCalled()
	})

	it("accepts a subscribe function with no cleanup", () => {
		const subscribe = vi.fn()
		const { unmount } = renderHook(() => useSubscription(subscribe))
		expect(() => unmount()).not.toThrow()
	})

	it("pairs every subscribe with a cleanup under Strict Mode", () => {
		let active = 0
		const subscribe = () => {
			active += 1
			return () => {
				active -= 1
			}
		}
		const wrapper = ({ children }: { children: ReactNode }) =>
			createElement(StrictMode, null, children)
		const { unmount } = renderHook(() => useSubscription(subscribe), { wrapper })
		expect(active).toBe(1)
		unmount()
		expect(active).toBe(0)
	})
})
