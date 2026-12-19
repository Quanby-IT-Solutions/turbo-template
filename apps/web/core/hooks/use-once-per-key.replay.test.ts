import type * as React from "react"
import { renderHook } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { useOncePerKey } from "./use-once-per-key"

// Strict Mode replays effects (run, clean up, run again) in development, but a
// `renderHook` wrapper does not reliably trigger the replay here, so it is
// simulated: every effect runs twice, exactly as a replayed mount would. This
// is the test that fails if the once-per-key guard is removed.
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
