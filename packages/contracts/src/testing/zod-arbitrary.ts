import * as fc from "fast-check"
import { z } from "zod"

export interface Arbitraries {
	/** Inputs the schema must accept. */
	valid: fc.Arbitrary<unknown>
	/** Boundary inputs, run on every property run rather than left to chance. */
	edges: unknown[]
	/** Inputs the schema must reject. */
	invalid: unknown[]
}

const UNBOUNDED_STRING = 64

/** Arbitraries read from a Zod schema, for the schema types the contracts use. */
export function arbitrariesFor(schema: z.core.$ZodType): Arbitraries {
	if (schema instanceof z.ZodObject) return forObject(schema.shape)
	if (schema instanceof z.ZodString) return forString(schema)
	if (schema instanceof z.ZodNumber) return forInteger(schema)
	if (schema instanceof z.ZodBoolean) return forValues([true, false], ["true"])
	if (schema instanceof z.ZodEnum) return forValues(schema.options, ["not-a-member"])
	if (schema instanceof z.ZodOptional || schema instanceof z.ZodDefault) {
		return alsoAccepting(arbitrariesFor(schema.unwrap()), undefined)
	}
	if (schema instanceof z.ZodNullable) {
		return alsoAccepting(arbitrariesFor(schema.unwrap()), null)
	}
	if (schema instanceof z.ZodArray) {
		if (schema.def.checks?.length) throw new Error("No arbitrary for array bounds")
		return forArray(arbitrariesFor(schema.element))
	}
	throw new Error(`No arbitrary for Zod type "${schema._zod.def.type}"`)
}

function forValues(values: unknown[], invalid: unknown[]): Arbitraries {
	return { valid: fc.constantFrom(...values), edges: values, invalid }
}

function alsoAccepting(inner: Arbitraries, extra: null | undefined): Arbitraries {
	return {
		valid: fc.oneof(inner.valid, fc.constant(extra)),
		edges: [...inner.edges, extra],
		invalid: inner.invalid,
	}
}

function forArray(item: Arbitraries): Arbitraries {
	return {
		valid: fc.array(item.valid, { maxLength: 8 }),
		edges: [[], item.edges],
		invalid: item.invalid.map(value => [value]),
	}
}

/** Each field's boundaries are tried one at a time against an otherwise valid object. */
function forObject(shape: z.core.$ZodShape): Arbitraries {
	const fields = Object.entries(shape).map(([key, field]) => [key, arbitrariesFor(field)] as const)
	const base: Record<string, unknown> = Object.fromEntries(
		fields.map(([key, field]) => [key, field.edges[0]])
	)
	const vary = (pick: (field: Arbitraries) => unknown[]) =>
		fields.flatMap(([key, field]) => pick(field).map(value => ({ ...base, [key]: value })))

	const missing = Object.entries(shape)
		.filter(([, field]) => !z.safeParse(field, undefined).success)
		.map(([key]) => Object.fromEntries(Object.entries(base).filter(([other]) => other !== key)))

	return {
		valid: fc.record(Object.fromEntries(fields.map(([key, field]) => [key, field.valid]))),
		edges: [base, ...vary(field => field.edges)],
		invalid: [null, "not-an-object", ...missing, ...vary(field => field.invalid)],
	}
}

function forString(schema: z.ZodString): Arbitraries {
	if (schema.format === "email") return forEmail()
	if (schema.format !== null) throw new Error(`No arbitrary for string format "${schema.format}"`)

	// Zod counts code points, so an emoji spends one of the limit and two of `.length`.
	const min = schema.minLength ?? 0
	const max = schema.maxLength
	const limit = max ?? UNBOUNDED_STRING
	const fill = (unit: string, length: number) => unit.repeat(length)

	const edges = [
		fill("a", min),
		fill("é", limit),
		fill("😀", limit),
		fill("\u200B", Math.max(min, 1)),
		fill(" ", Math.max(min, 1)),
		...(max === null ? [fill("a", 10_000)] : [fill("a", max)]),
	]
	return {
		valid: fc.oneof(
			fc.string({ unit: "binary", minLength: min, maxLength: limit }),
			fc.constantFrom(...edges)
		),
		edges,
		invalid: [
			...(min > 0 ? [fill("a", min - 1)] : []),
			...(max === null ? [] : [fill("a", max + 1), fill("😀", max + 1)]),
			42,
		],
	}
}

function forEmail(): Arbitraries {
	const email = fc
		.tuple(
			fc.stringMatching(/^[A-Za-z0-9_+-]{1,20}$/),
			fc.stringMatching(/^[a-z0-9]{1,12}$/),
			fc.stringMatching(/^[a-z]{2,6}$/)
		)
		.map(([local, domain, suffix]) => `${local}@${domain}.${suffix}`)
	return {
		valid: email,
		edges: ["a@b.co", `${"a".repeat(64)}@example.com`],
		invalid: ["", "not-an-email", "a@b", "é@example.com", "a b@example.com"],
	}
}

function forInteger(schema: z.ZodNumber): Arbitraries {
	// `positive()` reports 0 as its minimum while rejecting it.
	const bound = (limit: number | null, fallback: number, step: 1 | -1) => {
		const value = limit === null || !Number.isFinite(limit) ? fallback : limit
		return z.number().safeParse(value).success && schema.safeParse(value).success
			? value
			: value + step
	}
	const min = bound(schema.minValue, Number.MIN_SAFE_INTEGER, 1)
	const max = bound(schema.maxValue, Number.MAX_SAFE_INTEGER, -1)
	const integers = fc.integer({ min: Math.max(min, -1e9), max: Math.min(max, 1e9) })
	const coerced = schema.def.coerce === true

	return {
		valid: coerced ? fc.oneof(integers, integers.map(String)) : integers,
		edges: coerced ? [min, max, String(min), String(max)] : [min, max],
		invalid: [min - 1, max + 1, min + 0.5, "one"],
	}
}
