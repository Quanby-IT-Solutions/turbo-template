import localFont from "next/font/local"

import { cn } from "@/core/lib/utils"

import { AgentsSection } from "./agents-section"
import { AppsSection } from "./apps-section"
import { ArchitectureSection } from "./architecture-section"
import { ChecksSection } from "./checks-section"
import { ClosingSection } from "./closing-section"
import { CommandsSection } from "./commands-section"
import { ContractSection } from "./contract-section"
import { FreshVisit } from "./fresh-visit"
import { Hero } from "./hero"
import { LandingMotionLoader } from "./landing-motion-loader"
import { SiteHeader } from "./site-header"
import { StackSection } from "./stack-section"
import { StartSection } from "./start-section"

import "../landing.css"

const anybody = localFont({
	src: "../fonts/anybody-latin.woff2",
	variable: "--font-anybody",
	weight: "100 900",
	declarations: [{ prop: "font-stretch", value: "50% 150%" }],
	display: "swap",
})

/** `name` is the signed-in person, or null for a visitor. */
export function LandingPage({ name }: { name: string | null }) {
	return (
		<div className={cn("relay", anybody.variable)} data-relay>
			<FreshVisit />
			<a className="relay-skip" href="#content">
				Skip to content
			</a>
			<SiteHeader isLoggedIn={name !== null} />
			<main id="content" tabIndex={-1}>
				<Hero name={name} />
				<AppsSection />
				<StackSection />
				<ArchitectureSection />
				<CommandsSection />
				<ContractSection />
				<AgentsSection />
				<ChecksSection />
				<StartSection />
			</main>
			<ClosingSection />
			<LandingMotionLoader />
		</div>
	)
}
