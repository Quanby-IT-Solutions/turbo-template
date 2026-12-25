"use client"

import { Component, type ReactNode } from "react"
import dynamic from "next/dynamic"

/**
 * GSAP and every scene, in one chunk of their own that arrives after the page.
 * If the chunk never comes, there is simply no motion.
 */
const LandingMotion = dynamic(
	() =>
		import("./landing-motion").then(
			module => module.LandingMotion,
			() => NoMotion
		),
	{ ssr: false }
)

function NoMotion() {
	return null
}

/** A scene that throws must not take the page down with it. */
class MotionBoundary extends Component<{ children: ReactNode }, { hasFailed: boolean }> {
	override state = { hasFailed: false }

	static getDerivedStateFromError() {
		return { hasFailed: true }
	}

	override render() {
		return this.state.hasFailed ? null : this.props.children
	}
}

export function LandingMotionLoader() {
	return (
		<MotionBoundary>
			<LandingMotion />
		</MotionBoundary>
	)
}
