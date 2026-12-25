/// <reference types="next/image-types/global" />
import Image, { type StaticImageData } from "next/image"

import apiReferenceNarrow from "../images/api-reference-narrow.webp"
import apiReference from "../images/api-reference.webp"
import dashboardNarrow from "../images/dashboard-narrow.webp"
import dashboard from "../images/dashboard.webp"
import mobileHome from "../images/mobile-home.webp"
import mobileTodos from "../images/mobile-todos.webp"
import { apps } from "../lib/landing-facts"

type Capture = { src: StaticImageData; alt: string; only?: "narrow" | "wide" }

/** The running apps, with sample todos. Small screens get their own, large enough to read. */
const captures: Record<(typeof apps)[number]["name"], Capture[]> = {
	web: [
		{
			src: dashboard,
			alt: "The web dashboard, with totals, quick actions and recent todos",
			only: "wide",
		},
		{
			src: dashboardNarrow,
			alt: "The web dashboard on a phone, with quick actions and recent todos",
			only: "narrow",
		},
	],
	backend: [
		{
			src: apiReference,
			alt: "The API reference for listing todos, with a request and its answer",
			only: "wide",
		},
		{
			src: apiReferenceNarrow,
			alt: "The API reference on a phone, open at the five todo routes",
			only: "narrow",
		},
	],
	mobile: [
		{ src: mobileHome, alt: "The iOS home screen, showing two of six todos done" },
		{ src: mobileTodos, alt: "The Android todo list" },
	],
}

/** The three lanes come down from the hero, and each one turns off into its own app. */
export function AppsSection() {
	return (
		<section className="relay-apps" aria-labelledby="apps-title" data-scene="apps">
			<div className="relay-apps-intro">
				<h2 id="apps-title" className="relay-h2">
					Three apps leave the line together
				</h2>
				<p>
					They share one repository, one install and one pull request. Change the API and the web
					page that calls it in the same commit.
				</p>
			</div>
			{apps.map((app, index) => (
				<div key={app.name} className="relay-lane" data-lane={index} aria-hidden="true">
					<span className="relay-lane-baton" data-lane-baton />
					{/* The same baton while it runs. A drawn line can bend round the corner. */}
					<svg className="relay-lane-run" fill="none">
						<path data-lane-run />
					</svg>
				</div>
			))}
			{apps.map((app, index) => (
				<article key={app.name} className="relay-app" data-app={index}>
					<div className="relay-app-text">
						<h3 data-app-name>{app.title}</h3>
						<div className="relay-app-detail">
							<p>
								<strong>{app.framework}.</strong> {app.body}
							</p>
							<p className="relay-app-stack">{app.stack.join(", ")}</p>
							<p className="relay-app-where">{app.where}</p>
						</div>
					</div>
					<div className="relay-app-captures">
						{captures[app.name].map(({ src, alt, only }) => (
							<Image
								key={alt}
								src={src}
								alt={alt}
								data-capture
								data-only={only}
								sizes={
									app.name === "mobile"
										? "(min-width: 64rem) 17vw, 34vw"
										: "(min-width: 64rem) 36vw, 72vw"
								}
							/>
						))}
					</div>
				</article>
			))}
		</section>
	)
}
