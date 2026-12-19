import type * as React from "react"
import { render } from "@testing-library/react"
import type * as Recharts from "recharts"
import { describe, expect, it, vi } from "vitest"

import { ChartContainer, ChartLegendContent, ChartTooltipContent, type ChartConfig } from "./chart"

// jsdom has no layout, so ResponsiveContainer would measure 0x0 and render
// nothing. The content components only need the chart context it sits inside.
vi.mock("recharts", async importOriginal => ({
	...(await importOriginal<typeof Recharts>()),
	ResponsiveContainer: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

const config = { desktop: { label: "Desktop", color: "#111111" } } satisfies ChartConfig

type TooltipProps = React.ComponentProps<typeof ChartTooltipContent>
type TooltipPayload = NonNullable<TooltipProps["payload"]>

function row(datum: Record<string, unknown>): TooltipPayload {
	return [{ dataKey: "desktop", name: "desktop", value: 10, color: "#222222", payload: datum }]
}

function indicatorColor(container: HTMLElement) {
	const indicator = container.querySelector<HTMLElement>("div[style]")
	return indicator?.style.getPropertyValue("--color-bg")
}

function renderTooltip(props: Partial<TooltipProps>) {
	return render(
		<ChartContainer config={config}>
			<ChartTooltipContent active hideLabel {...props} />
		</ChartContainer>
	)
}

describe("ChartTooltipContent", () => {
	it("uses the datum's fill for the indicator when it is a string", () => {
		const { container } = renderTooltip({ payload: row({ fill: "#ff0000" }) })
		expect(indicatorColor(container)).toBe("#ff0000")
	})

	it("falls back to the series color when the datum fill is not a string", () => {
		const { container } = renderTooltip({ payload: row({ fill: 42 }) })
		expect(indicatorColor(container)).toBe("#222222")
	})

	it("prefers an explicit color over the datum fill", () => {
		const { container } = renderTooltip({ payload: row({ fill: "#ff0000" }), color: "#00ff00" })
		expect(indicatorColor(container)).toBe("#00ff00")
	})

	it("passes the tooltip payload array to the formatter, as recharts types it", () => {
		const payload = row({ fill: "#ff0000" })
		const formatter = vi.fn<NonNullable<TooltipProps["formatter"]>>(() => "formatted")
		const { getByText } = renderTooltip({ payload, formatter })
		expect(getByText("formatted")).toBeInTheDocument()
		expect(formatter).toHaveBeenCalledWith(10, "desktop", payload[0], 0, payload)
	})
})

describe("ChartLegendContent", () => {
	it("renders one entry per series, keyed by its value", () => {
		const { getByText } = render(
			<ChartContainer config={config}>
				<ChartLegendContent
					payload={[{ value: "desktop", dataKey: "desktop", color: "#111111" }]}
				/>
			</ChartContainer>
		)
		expect(getByText("Desktop")).toBeInTheDocument()
	})
})
