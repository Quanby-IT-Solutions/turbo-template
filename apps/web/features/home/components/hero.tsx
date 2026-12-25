import { USE_TEMPLATE_URL } from "../lib/landing-facts"
import { NavigationLinks } from "./navigation-links"

/** Lines first, then the baton on the middle lane. Both views share the page's lane positions. */
const views = [
	{
		id: "wide",
		viewBox: "0 0 1600 2400",
		lines: [
			"M -40 60H1060A306 306 0 0 1 1366 366V2400",
			"M -40 122H1060A244 244 0 0 1 1304 366V2400",
			"M -40 184H1060A182 182 0 0 1 1242 366V2400",
			"M -40 246H1060A120 120 0 0 1 1180 366V2400",
		],
		middle: "M -40 153H1060A213 213 0 0 1 1273 366V2400",
		labels: [
			{ text: "Mobile", x: 72, y: 99 },
			{ text: "Backend", x: 72, y: 161 },
			{ text: "Web", x: 72, y: 223 },
		],
	},
	{
		id: "narrow",
		viewBox: "0 0 390 1800",
		lines: [
			"M -20 24H262A116 116 0 0 1 378 140V1800",
			"M -20 50H262A90 90 0 0 1 352 140V1800",
			"M -20 76H262A64 64 0 0 1 326 140V1800",
			"M -20 102H262A38 38 0 0 1 300 140V1800",
		],
		middle: "M -20 63H262A77 77 0 0 1 339 140V1800",
		labels: [
			{ text: "Mobile", x: 20, y: 41 },
			{ text: "Backend", x: 20, y: 67 },
			{ text: "Web", x: 20, y: 93 },
		],
	},
] as const

export function Hero({ name }: { name: string | null }) {
	return (
		<section className="relay-hero" aria-labelledby="hero-title" data-scene="hero">
			{views.map(view => (
				<svg
					key={view.id}
					className="relay-hero-track"
					data-view={view.id}
					viewBox={view.viewBox}
					aria-hidden="true"
					fill="none"
				>
					{view.lines.map((d, index) => (
						<path key={d} d={d} pathLength={1} className="relay-line" data-line={index} />
					))}
					{view.labels.map(label => (
						<text key={label.text} x={label.x} y={label.y} className="relay-lane-label">
							{label.text}
						</text>
					))}
					<path d={view.middle} className="relay-baton" data-hero-baton />
				</svg>
			))}
			<div className="relay-hero-infield">
				<h1 id="hero-title" className="relay-title" data-hero-title>
					<span>TURBO </span>
					<span>TEMPLATE.</span>
				</h1>
				<div className="relay-hero-copy">
					<p className="relay-greeting">
						{name === null ? (
							<>
								Welcome <span>Everyone!</span>
							</>
						) : (
							<>
								Hello <span>{name}</span>
							</>
						)}
					</p>
					<p className="relay-lead">
						A full-stack monorepo template: Next.js, NestJS and Flutter in one repository. One typed
						contract keeps the web app and the API in step.
					</p>
					<div className="relay-actions">
						<a className="relay-button" href={USE_TEMPLATE_URL} target="_blank" rel="noreferrer">
							Use this template
						</a>
						<a className="relay-button relay-button-quiet" href="#start">
							Set it up
						</a>
					</div>
				</div>
				<NavigationLinks />
			</div>
		</section>
	)
}
