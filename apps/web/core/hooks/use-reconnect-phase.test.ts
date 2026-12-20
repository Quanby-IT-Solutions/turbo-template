import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { useReconnectPhase, type ReconnectInput } from "./use-reconnect-phase"

const start: ReconnectInput = { isOnline: true, queuedCount: 0, syncingCount: 0 }

function setup() {
	return renderHook((input: ReconnectInput) => useReconnectPhase(input), { initialProps: start })
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe("useReconnectPhase", () => {
	it("stays idle while steadily online, even when online mutations run", () => {
		const { result, rerender } = setup()
		rerender({ ...start, syncingCount: 1 })
		rerender({ ...start, syncingCount: 0 })
		expect(result.current).toBe("idle")
	})

	it("flashes reconnected after an offline→online edge with nothing queued, then hides after 3s", () => {
		const { result, rerender } = setup()
		rerender({ ...start, isOnline: false })
		expect(result.current).toBe("idle")
		rerender({ ...start, isOnline: true })
		expect(result.current).toBe("reconnected")
		act(() => {
			vi.advanceTimersByTime(2999)
		})
		expect(result.current).toBe("reconnected")
		act(() => {
			vi.advanceTimersByTime(1)
		})
		expect(result.current).toBe("idle")
	})

	it("shows syncing while queued writes replay, then reconnected once they drain", () => {
		const { result, rerender } = setup()
		rerender({ isOnline: false, queuedCount: 2, syncingCount: 0 })
		rerender({ isOnline: true, queuedCount: 2, syncingCount: 0 })
		expect(result.current).toBe("syncing")
		rerender({ isOnline: true, queuedCount: 0, syncingCount: 2 })
		expect(result.current).toBe("syncing")
		rerender({ isOnline: true, queuedCount: 0, syncingCount: 0 })
		expect(result.current).toBe("reconnected")
		act(() => {
			vi.advanceTimersByTime(3000)
		})
		expect(result.current).toBe("idle")
	})

	it("flashes reconnected when the replay drains in the same render as the reconnect", () => {
		const { result, rerender } = setup()
		rerender({ isOnline: false, queuedCount: 1, syncingCount: 2 })
		rerender({ isOnline: true, queuedCount: 1, syncingCount: 0 })
		expect(result.current).toBe("reconnected")
	})

	it("does not flash again for online writes after the badge has hidden", () => {
		const { result, rerender } = setup()
		rerender({ ...start, isOnline: false })
		rerender({ ...start })
		act(() => {
			vi.advanceTimersByTime(3000)
		})
		expect(result.current).toBe("idle")
		rerender({ ...start, syncingCount: 1 })
		rerender({ ...start, syncingCount: 0 })
		expect(result.current).toBe("idle")
	})

	it("drops back to idle when connectivity is lost mid-sync", () => {
		const { result, rerender } = setup()
		rerender({ isOnline: false, queuedCount: 1, syncingCount: 0 })
		rerender({ isOnline: true, queuedCount: 1, syncingCount: 1 })
		expect(result.current).toBe("syncing")
		rerender({ isOnline: false, queuedCount: 1, syncingCount: 0 })
		expect(result.current).toBe("idle")
	})
})
