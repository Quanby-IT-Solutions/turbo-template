import { ThemeToggle } from "@/core/components/theme-toggle"

import { sections, USE_TEMPLATE_URL } from "../lib/landing-facts"
import { HomeCtaButton } from "./home-cta-button"
import { LaneMark } from "./lane-mark"
import { SectionMenu } from "./section-menu"

export function SiteHeader({ isLoggedIn }: { isLoggedIn: boolean }) {
	return (
		<header className="relay-header">
			<a href="#content" className="relay-brand" aria-label="Turbo Template, back to top">
				<LaneMark className="relay-brand-mark" />
				<span className="relay-brand-name">Turbo Template</span>
			</a>
			<nav aria-label="Page sections" className="relay-nav">
				<ul>
					{sections.map(section => (
						<li key={section.id}>
							<a href={`#${section.id}`}>{section.label}</a>
						</li>
					))}
				</ul>
			</nav>
			<div className="relay-header-actions">
				<ThemeToggle />
				{/* Appears once the hero's own button has left the window. */}
				<a className="relay-header-cta" href={USE_TEMPLATE_URL} target="_blank" rel="noreferrer">
					Use this template
				</a>
				<HomeCtaButton href="/login" isLoggedIn={isLoggedIn} />
				<SectionMenu />
			</div>
			<span className="relay-progress" aria-hidden="true">
				<span />
			</span>
		</header>
	)
}
