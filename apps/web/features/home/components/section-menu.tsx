"use client"

import { useRef } from "react"

import { sections, USE_TEMPLATE_URL } from "../lib/landing-facts"

/** The section links on small screens. A native disclosure, so it opens without JavaScript. */
export function SectionMenu() {
	const menu = useRef<HTMLDetailsElement>(null)
	const close = () => menu.current?.removeAttribute("open")

	return (
		<details
			ref={menu}
			className="relay-menu"
			onBlur={event => {
				const next = event.relatedTarget
				if (next && !event.currentTarget.contains(next)) close()
			}}
			onKeyDown={event => {
				if (event.key !== "Escape") return
				close()
				menu.current?.querySelector("summary")?.focus()
			}}
		>
			<summary>Menu</summary>
			<nav aria-label="Page sections">
				<ul>
					{sections.map(section => (
						<li key={section.id}>
							<a href={`#${section.id}`} onClick={close}>
								{section.label}
							</a>
						</li>
					))}
					<li>
						<a href={USE_TEMPLATE_URL} target="_blank" rel="noreferrer" onClick={close}>
							Use this template
						</a>
					</li>
				</ul>
			</nav>
		</details>
	)
}
