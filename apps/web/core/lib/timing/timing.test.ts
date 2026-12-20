import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { delay, repeatEvery, withTimeout } from "./timing"

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe("delay", () => {
	it("resolves after the given time, not before", async () => {
		const done = vi.fn()
		void delay(1000).then(done)
		await vi.advanceTimersByTimeAsync(999)
		expect(done).not.toHaveBeenCalled()
		await vi.advanceTimersByTimeAsync(1)
		expect(done).toHaveBeenCalledTimes(1)
	})

	it("rejects with an AbortError and clears its timer when aborted", async () => {
		const controller = new AbortController()
		const pending = delay(1000, { signal: controller.signal })
		expect(vi.getTimerCount()).toBe(1)
		controller.abort()
		await expect(pending).rejects.toMatchObject({ name: "AbortError" })
		expect(vi.getTimerCount()).toBe(0)
	})

	it("rejects at once, without a timer, when the signal is already aborted", async () => {
		const pending = delay(1000, { signal: AbortSignal.abort() })
		expect(vi.getTimerCount()).toBe(0)
		await expect(pending).rejects.toMatchObject({ name: "AbortError" })
	})

	it("refuses a zero or negative delay, which would only hide an ordering bug", () => {
		expect(() => delay(0)).toThrow(/ordering/)
		expect(() => delay(-5)).toThrow(/ordering/)
	})

	it("refuses a delay the browser would clamp to firing at once", () => {
		expect(() => delay(Number.POSITIVE_INFINITY)).toThrow(/clamp/)
		expect(() => delay(2 ** 31)).toThrow(/clamp/)
		void delay(2 ** 31 - 1).catch(() => undefined)
		expect(vi.getTimerCount()).toBe(1)
	})

	it("stops listening to the signal once it resolves", async () => {
		const controller = new AbortController()
		const remove = vi.spyOn(controller.signal, "removeEventListener")
		const pending = delay(100, { signal: controller.signal })
		await vi.advanceTimersByTimeAsync(100)
		await pending
		expect(remove).toHaveBeenCalledWith("abort", expect.any(Function))
	})
})

describe("withTimeout", () => {
	it("passes the result through and clears the timer when the work finishes first", async () => {
		const result = await withTimeout(async () => "ok", 5000)
		expect(result).toBe("ok")
		expect(vi.getTimerCount()).toBe(0)
	})

	it("aborts the work's signal after the timeout", async () => {
		let seen: AbortSignal | undefined
		const pending = withTimeout(
			signal =>
				new Promise<never>((_, reject) => {
					seen = signal
					signal.addEventListener("abort", () => reject(signal.reason))
				}),
			5000
		)
		const outcome = pending.catch((error: unknown) => error)
		await vi.advanceTimersByTimeAsync(4999)
		expect(seen?.aborted).toBe(false)
		await vi.advanceTimersByTimeAsync(1)
		expect(seen?.aborted).toBe(true)
		expect(await outcome).toMatchObject({ name: "TimeoutError" })
		expect(vi.getTimerCount()).toBe(0)
	})

	it("clears the timer when the work fails", async () => {
		await expect(withTimeout(() => Promise.reject(new Error("boom")), 5000)).rejects.toThrow("boom")
		expect(vi.getTimerCount()).toBe(0)
	})
})

describe("repeatEvery", () => {
	it("runs on every interval until stopped, and stopping clears the timer", () => {
		const tick = vi.fn()
		const stop = repeatEvery(15000, tick)
		vi.advanceTimersByTime(15000 * 3)
		expect(tick).toHaveBeenCalledTimes(3)
		stop()
		expect(vi.getTimerCount()).toBe(0)
		vi.advanceTimersByTime(15000)
		expect(tick).toHaveBeenCalledTimes(3)
	})

	it("refuses a zero interval", () => {
		expect(() => repeatEvery(0, () => undefined)).toThrow(/ordering/)
	})
})
