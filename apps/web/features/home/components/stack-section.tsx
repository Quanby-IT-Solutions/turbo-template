import { stack } from "../lib/landing-facts"

export function StackSection() {
	return (
		<section className="relay-stack" aria-labelledby="stack-title" data-scene="stack">
			<h2 id="stack-title" className="relay-stack-title">
				Chosen, wired together and kept up to date
			</h2>
			{stack.map((row, index) => (
				<ul key={row[0].name} className="relay-stack-row" data-stack-row={index}>
					{row.map(item => (
						<li key={item.name}>
							{item.name}
							{"major" in item && <span>{item.major}</span>}
						</li>
					))}
				</ul>
			))}
		</section>
	)
}
