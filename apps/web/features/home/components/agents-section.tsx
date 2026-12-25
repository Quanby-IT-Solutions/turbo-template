import { agents } from "../lib/landing-facts"
import { TaskPicker } from "./task-picker"

/** One source on the left, nine lanes out of it. Drawn in a 600 by 540 box, 60 per lane. */
const lanes = agents.map((agent, index) => {
	const y = 30 + index * 60
	// The outermost lane turns off first, so no lane ever crosses another.
	const x = 90 + (4 - Math.abs(index - 4)) * 62
	const radius = 30
	const turn = y < 270 ? 1 : -1
	return {
		id: agent.id,
		d:
			y === 270
				? "M0 270H600"
				: `M0 270H${x - radius}A${radius} ${radius} 0 0 ${y < 270 ? 0 : 1} ${x} ${270 - turn * radius}V${y + turn * radius}A${radius} ${radius} 0 0 ${y < 270 ? 1 : 0} ${x + radius} ${y}H600`,
	}
})

export function AgentsSection() {
	return (
		<section
			id="agents"
			className="relay-agents"
			aria-labelledby="agents-title"
			data-scene="agents"
		>
			<div className="relay-agents-intro">
				<h2 id="agents-title" className="relay-h2">
					Coach every AI agent from one folder
				</h2>
				<p>
					Write your rules and skills once, in <code>.ruler/</code>. One command,{" "}
					<code>pnpm ruler:apply</code>, sets up all nine of these.
				</p>
			</div>
			<div className="relay-fan">
				<p className="relay-fan-source">
					<code>.ruler/</code>
				</p>
				<svg viewBox="0 0 600 540" preserveAspectRatio="none" aria-hidden="true" fill="none">
					{lanes.map(lane => (
						<path key={lane.id} d={lane.d} className="relay-fan-base" />
					))}
					{lanes.map(lane => (
						<path key={lane.id} d={lane.d} className="relay-fan-run" data-fan />
					))}
				</svg>
				<ul>
					{agents.map(agent => (
						<li key={agent.id} data-agent>
							{agent.name}
						</li>
					))}
				</ul>
			</div>
			<TaskPicker />
		</section>
	)
}
