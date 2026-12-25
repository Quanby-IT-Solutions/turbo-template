import Link from "next/link"

import { REPO_URL, sections, USE_TEMPLATE_URL } from "../lib/landing-facts"
import { LaneMark } from "./lane-mark"

export function ClosingSection() {
	return (
		<footer className="relay-closing" data-scene="closing">
			<section className="relay-finish" aria-labelledby="closing-title">
				<h2 id="closing-title">Take the baton</h2>
				<div className="relay-finish-track" data-finish-track>
					<div className="relay-finish-run" data-finish-run>
						<a
							className="relay-finish-baton"
							href={USE_TEMPLATE_URL}
							target="_blank"
							rel="noreferrer"
							data-magnetic
						>
							<span>Start your repository</span>
						</a>
					</div>
				</div>
			</section>
			<div className="relay-footer">
				<p className="relay-footer-brand">
					<LaneMark className="relay-brand-mark" />
					<span>
						Turbo Template
						<br />
						by Quanby IT Solutions
					</span>
				</p>
				<nav aria-label="Footer">
					<ul>
						{sections.map(section => (
							<li key={section.id}>
								<a href={`#${section.id}`}>{section.label}</a>
							</li>
						))}
					</ul>
					<ul>
						<li>
							<a href={REPO_URL} target="_blank" rel="noreferrer">
								GitHub
							</a>
						</li>
						<li>
							<a href={`${REPO_URL}/issues`} target="_blank" rel="noreferrer">
								Report a problem
							</a>
						</li>
						<li>
							<Link href="/privacy">Privacy</Link>
						</li>
					</ul>
				</nav>
			</div>
		</footer>
	)
}
