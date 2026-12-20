import { afterEach, describe, expect, it, vi } from "vitest"

import { subscribeInstallPrompt } from "./use-install-prompt"

function mockStandalone(matches: boolean) {
	const listeners: Array<(event: { matches: boolean }) => void> = []
	const query = {
		matches,
		addEventListener: vi.fn((_: string, fn: (event: { matches: boolean }) => void) =>
			listeners.push(fn)
		),
		removeEventListener: vi.fn(),
	}
	vi.stubGlobal(
		"matchMedia",
		vi.fn(() => query)
	)
	return { query, listeners }
}

afterEach(() => vi.unstubAllGlobals())

describe("subscribeInstallPrompt", () => {
	it("reports the current standalone state and later display-mode changes", () => {
		const { listeners } = mockStandalone(true)
		const onInstalledChange = vi.fn()
		const stop = subscribeInstallPrompt({ onInstalledChange, onPrompt: vi.fn() })
		listeners[0]?.({ matches: false })
		expect(onInstalledChange.mock.calls).toEqual([[true], [false]])
		stop()
	})

	it("defers the browser prompt, and clears it once the app is installed", () => {
		mockStandalone(false)
		const onInstalledChange = vi.fn()
		const onPrompt = vi.fn()
		const stop = subscribeInstallPrompt({ onInstalledChange, onPrompt })
		const prompt = new Event("beforeinstallprompt", { cancelable: true })
		window.dispatchEvent(prompt)
		expect(prompt.defaultPrevented).toBe(true)
		expect(onPrompt).toHaveBeenLastCalledWith(prompt)
		window.dispatchEvent(new Event("appinstalled"))
		expect(onInstalledChange).toHaveBeenLastCalledWith(true)
		expect(onPrompt).toHaveBeenLastCalledWith(null)
		stop()
	})

	it("stops listening after cleanup", () => {
		const { query } = mockStandalone(false)
		const onPrompt = vi.fn()
		const stop = subscribeInstallPrompt({ onInstalledChange: vi.fn(), onPrompt })
		stop()
		window.dispatchEvent(new Event("beforeinstallprompt", { cancelable: true }))
		expect(onPrompt).not.toHaveBeenCalled()
		expect(query.removeEventListener).toHaveBeenCalledWith("change", expect.any(Function))
	})
})
