import { fanLanes } from "../lib/drawings"
import { agents } from "../lib/landing-facts"
import { TaskPicker } from "./task-picker"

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
					{fanLanes.map(lane => (
						<path key={lane.id} d={lane.d} className="relay-fan-base" />
					))}
					{fanLanes.map(lane => (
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
