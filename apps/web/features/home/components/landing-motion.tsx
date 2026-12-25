import { useScene, type Stage } from "@/core/motion/use-scene"

import { agentsScene } from "../motion/agents-scene"
import { appsScene } from "../motion/apps-scene"
import { architectureScene } from "../motion/architecture-scene"
import { checksScene } from "../motion/checks-scene"
import { closingScene } from "../motion/closing-scene"
import { commandsScene } from "../motion/commands-scene"
import { contractScene } from "../motion/contract-scene"
import { heroScene } from "../motion/hero-scene"
import { stackScene } from "../motion/stack-scene"
import { startScene } from "../motion/start-scene"

/** In page order. */
const scenes: ((stage: Stage) => void | (() => void))[] = [
	heroScene,
	appsScene,
	stackScene,
	architectureScene,
	commandsScene,
	contractScene,
	agentsScene,
	checksScene,
	startScene,
	closingScene,
]

function buildScenes(stage: Stage) {
	const cleanups = scenes.map(build => build(stage))
	return () => cleanups.forEach(cleanup => cleanup?.())
}

export function LandingMotion() {
	useScene("[data-relay]", buildScenes)
	return null
}
