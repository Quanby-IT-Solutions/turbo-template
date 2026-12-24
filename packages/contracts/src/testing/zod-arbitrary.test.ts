import * as fc from "fast-check"
import { describe, expect, it } from "vitest"
import { z } from "zod"

import { arbitrariesFor } from "./zod-arbitrary.js"

describe("arbitrariesFor", () => {
	const title = arbitrariesFor(z.string().min(1).max(8))

	it("puts the empty string and the over-length string outside the bounds", () => {
		expect(title.invalid).toEqual(expect.arrayContaining(["", "a".repeat(9)]))
	})

	it("generates both length limits and non-ASCII text", async () => {
		const samples = (await fc.sample(title.valid, { numRuns: 500, seed: 1 })).map(String)
		expect(samples.some(value => [...value].length === 1)).toBe(true)
		expect(samples.some(value => [...value].length === 8)).toBe(true)
		expect(samples.some(value => /[\u{10000}-\u{10FFFF}]/u.test(value))).toBe(true)
		expect(samples.every(value => [...value].length >= 1 && [...value].length <= 8)).toBe(true)
	})

	it("keeps the limits of an exclusive number bound", () => {
		const id = arbitrariesFor(z.coerce.number().int().positive())
		expect(id.edges).toEqual(expect.arrayContaining([1, "1", Number.MAX_SAFE_INTEGER]))
		expect(id.invalid).toContain(0)
	})

	it("treats a non-object and a missing required key as invalid", () => {
		const pair = arbitrariesFor(z.object({ name: z.string(), note: z.string().optional() }))
		expect(pair.invalid).toEqual(expect.arrayContaining([null, "not-an-object"]))
		expect(pair.invalid).toContainEqual({ note: "" })
		expect(pair.invalid).not.toContainEqual({ name: "" })
	})

	it("fails loudly on array bounds rather than skipping them", () => {
		expect(() => arbitrariesFor(z.array(z.string()).max(3))).toThrow(/No arbitrary/)
	})

	it("fails loudly on a type it cannot derive", () => {
		expect(() => arbitrariesFor(z.bigint())).toThrow(/No arbitrary/)
	})
})
