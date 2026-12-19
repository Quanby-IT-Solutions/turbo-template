import { createElement, StrictMode, type ReactNode } from "react"
import { renderHook } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { useOncePerKey } from "./use-once-per-key"

const strict = ({ children }: { children: ReactNode }) => createElement(StrictMode, null, children)

describe("useOncePerKey", () => {
	it("runs once for a key, even when Strict Mode replays effects", () => {
		const run = vi.fn()
		const { rerender } = renderHook(() => useOncePerKey("token-a", run), { wrapper: strict })
		rerender()
		expect(run).toHaveBeenCalledTimes(1)
		expect(run).toHaveBeenCalledWith("token-a")
	})

	it("does nothing for a null or empty key", () => {
		const run = vi.fn()
		renderHook(() => useOncePerKey(null, run))
		renderHook(() => useOncePerKey("", run))
		expect(run).not.toHaveBeenCalled()
	})

	it("runs again when the key changes, and only once per key", () => {
		const run = vi.fn()
		const { rerender } = renderHook(({ key }) => useOncePerKey(key, run), {
			initialProps: { key: "a" as string | null },
		})
		rerender({ key: "b" })
		rerender({ key: "b" })
		expect(run.mock.calls).toEqual([["a"], ["b"]])
	})

	it("uses the latest run function without re-running for the same key", () => {
		const first = vi.fn()
		const second = vi.fn()
		const { rerender } = renderHook(({ fn }) => useOncePerKey("k", fn), {
			initialProps: { fn: first },
		})
		rerender({ fn: second })
		expect(first).toHaveBeenCalledTimes(1)
		expect(second).not.toHaveBeenCalled()
	})
})
