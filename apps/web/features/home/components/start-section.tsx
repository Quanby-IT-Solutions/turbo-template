import type { CSSProperties } from "react"

import { REPO_URL, startSteps } from "../lib/landing-facts"
import { CopyButton } from "./copy-button"

/** Five lanes with a staggered start, numbered the way a track is. */
export function StartSection() {
	return (
		<section id="start" className="relay-start" aria-labelledby="start-title" data-scene="start">
			<div className="relay-start-intro">
				<h2 id="start-title" className="relay-h2">
					On your marks
				</h2>
				<p>
					Five steps from an empty folder to a running app. The{" "}
					<a href={`${REPO_URL}#quick-start`} target="_blank" rel="noreferrer">
						README
					</a>{" "}
					has the details.
				</p>
			</div>
			<ol>
				{startSteps.map((step, index) => (
					<li
						key={step.title}
						className="relay-step"
						data-step={index}
						style={{ "--step": index } as CSSProperties}
					>
						<span className="relay-step-number" aria-hidden="true" data-step-number>
							{index + 1}
						</span>
						<div className="relay-step-text">
							<h3>{step.title}</h3>
							<p>{step.body}</p>
						</div>
						<div className="relay-step-code">
							<pre>
								<code>{step.code}</code>
							</pre>
							<CopyButton text={step.code} label={step.title} />
						</div>
					</li>
				))}
			</ol>
		</section>
	)
}
