import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { Slider } from "./slider"

function thumbs(container: HTMLElement) {
	return container.querySelectorAll("[data-slot=slider-thumb]").length
}

describe("Slider", () => {
	it("renders one thumb per controlled value", () => {
		const { container } = render(<Slider value={[10, 40, 70]} />)
		expect(thumbs(container)).toBe(3)
	})

	it("renders one thumb per default value when uncontrolled", () => {
		const { container } = render(<Slider defaultValue={[25]} />)
		expect(thumbs(container)).toBe(1)
	})

	it("falls back to a min/max pair when the value is a single number", () => {
		const { container } = render(<Slider value={30} />)
		expect(thumbs(container)).toBe(2)
	})

	it("falls back to a min/max pair when no value is given", () => {
		const { container } = render(<Slider />)
		expect(thumbs(container)).toBe(2)
	})
})
