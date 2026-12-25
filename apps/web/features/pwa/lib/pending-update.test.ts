import { describe, expect, it } from "vitest"

import { pendingUpdate } from "./pending-update"

const worker = (name: string) => ({ scriptURL: name }) as ServiceWorker

describe("pendingUpdate", () => {
	it("ignores a first install, which waits with nothing active before it", () => {
		expect(pendingUpdate({ waiting: worker("new"), active: null })).toBeNull()
	})

	it("offers a worker that waits behind an active one", () => {
		const waiting = worker("new")
		expect(pendingUpdate({ waiting, active: worker("old") })).toBe(waiting)
	})

	it("offers nothing when no worker waits", () => {
		expect(pendingUpdate({ waiting: null, active: worker("old") })).toBeNull()
	})
})
