import { useScenes, type Scene } from "@/core/motion/use-scene"

import { agentsScene } from "../motion/agents-scene"
import { appsScene } from "../motion/apps-scene"
import { architectureScene } from "../motion/architecture-scene"
import { checksScene } from "../motion/checks-scene"
import { closingScene } from "../motion/closing-scene"
import { commandsScene } from "../motion/commands-scene"
import { contractScene } from "../motion/contract-scene"
import { heroScene } from "../motion/hero-scene"
import { layOutScenes } from "../motion/lay-out-scenes"
import { stackScene } from "../motion/stack-scene"
import { startScene } from "../motion/start-scene"

/** In page order. */
const scenes: Scene[] = [
	...layOutScenes,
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

export function LandingMotion() {
	useScenes("[data-relay]", scenes)
	return null
}
