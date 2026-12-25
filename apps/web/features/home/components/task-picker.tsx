"use client"

import { useState } from "react"

import { agentTasks } from "../lib/landing-facts"

export function TaskPicker() {
	const [index, setIndex] = useState(0)
	const task = agentTasks[index]!

	return (
		<div className="relay-tasks">
			<h3>Ask for the work, and the right skills load</h3>
			<div className="relay-tasks-asks" role="group" aria-label="Example requests">
				{agentTasks.map((item, itemIndex) => (
					<button
						key={item.ask}
						type="button"
						aria-pressed={itemIndex === index}
						onClick={() => setIndex(itemIndex)}
					>
						{item.ask}
					</button>
				))}
			</div>
			<div className="relay-tasks-answer" aria-live="polite">
				<p className="relay-tasks-agent">{task.agent}</p>
				<ol key={task.ask}>
					{task.skills.map(skill => (
						<li key={skill}>{skill}</li>
					))}
				</ol>
				<p>{task.result}</p>
			</div>
		</div>
	)
}
