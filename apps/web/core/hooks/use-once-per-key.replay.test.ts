import type * as React from "react"
import { renderHook } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { useOncePerKey } from "./use-once-per-key"

// Strict Mode replays effects (run, clean up, run again) in development. This
// test environment does not, so the replay is simulated: every effect runs
// twice, exactly as a replayed mount would.
vi.mock("react", async () => {
	const actual = await vi.importActual<typeof React>("react")
	return {
		...actual,
		useEffect: (effect: () => void | (() => void), deps?: readonly unknown[]) =>
			actual.useEffect(() => {
				const first = effect()
				if (typeof first === "function") first()
				return effect()
			}, deps),
	}
})

describe("useOncePerKey under a replayed effect", () => {
	it("still runs only once for the key", () => {
		const run = vi.fn()
		renderHook(() => useOncePerKey("single-use-token", run))
		expect(run).toHaveBeenCalledTimes(1)
	})
})
