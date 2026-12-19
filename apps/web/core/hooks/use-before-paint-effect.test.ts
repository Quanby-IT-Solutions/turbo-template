import { useEffect, useLayoutEffect } from "react"
import { renderHook } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { useBeforePaintEffect } from "./use-before-paint-effect"

describe("useBeforePaintEffect", () => {
	it("is the layout-phase effect in the browser, so it runs before paint", () => {
		expect(useBeforePaintEffect).toBe(useLayoutEffect)
		expect(useBeforePaintEffect).not.toBe(useEffect)
	})

	it("runs its callback after commit and its cleanup on unmount", () => {
		const cleanup = vi.fn()
		const effect = vi.fn(() => cleanup)
		const { unmount } = renderHook(() => useBeforePaintEffect(effect, []))
		expect(effect).toHaveBeenCalledTimes(1)
		unmount()
		expect(cleanup).toHaveBeenCalledTimes(1)
	})

	it("falls back to useEffect where there is no window (server render)", async () => {
		vi.resetModules()
		vi.stubGlobal("window", undefined)
		try {
			const mod = await import("./use-before-paint-effect")
			expect(mod.useBeforePaintEffect).toBe(useEffect)
		} finally {
			vi.unstubAllGlobals()
			vi.resetModules()
		}
	})
})
