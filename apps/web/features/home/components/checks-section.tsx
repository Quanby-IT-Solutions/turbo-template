import { checks } from "../lib/landing-facts"

const STEP = 200
const GROUND = 250
/** The baton's route: along the ground, then a jump over each hurdle. */
const route = checks.reduce((path, _, index) => {
	const x = STEP * index + STEP / 2
	return `${path}H${x - 74}C${x - 40} ${GROUND} ${x - 36} 92 ${x} 92S${x + 40} ${GROUND} ${x + 74} ${GROUND}`
}, `M -120 ${GROUND}`)

export function ChecksSection() {
	return (
		<section
			id="checks"
			className="relay-checks"
			aria-labelledby="checks-title"
			data-scene="checks"
		>
			<div className="relay-checks-intro">
				<h2 id="checks-title" className="relay-h2">
					Six hurdles before a change gets in
				</h2>
				<p>The first three run before you push. The others run on the pull request.</p>
			</div>
			<div className="relay-hurdles">
				<svg viewBox="0 0 1200 290" aria-hidden="true" fill="none">
					<path d="M -120 262H1320M-120 282H1320" className="relay-ground" />
					{checks.map((check, index) => {
						const x = STEP * index + STEP / 2
						return (
							<g key={check.title} className="relay-hurdle" data-hurdle={index}>
								<path d={`M${x - 26} 262V150M${x + 26} 262V150`} />
								<path d={`M${x - 36} 150H${x + 36}`} className="relay-hurdle-bar" />
							</g>
						)
					})}
					<path d={`${route}H1320`} className="relay-jump-trail" />
					<path d={`${route}H1320`} className="relay-jump-baton" data-jump />
				</svg>
				<ol>
					{checks.map(check => (
						<li key={check.title}>
							<h3>{check.title}</h3>
							<p>{check.body}</p>
							<p className="relay-check-stage">{check.stage}</p>
						</li>
					))}
				</ol>
			</div>
		</section>
	)
}
