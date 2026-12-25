import { WorkspaceExplorer } from "./workspace-explorer"

export function ArchitectureSection() {
	return (
		<section className="relay-arch" aria-labelledby="arch-title" data-scene="architecture">
			{/* While the scene is held, a link here lands on the finished stadium. */}
			<span id="architecture" className="relay-arch-anchor" />
			<div className="relay-arch-hold">
				<WorkspaceExplorer>
					<h2 id="arch-title" className="relay-h2">
						Eleven workspaces, one stadium
					</h2>
				</WorkspaceExplorer>
			</div>
		</section>
	)
}
