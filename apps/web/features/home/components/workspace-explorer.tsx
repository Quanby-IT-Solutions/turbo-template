"use client"

import { useState, type CSSProperties, type ReactNode } from "react"

import { tiers } from "../lib/landing-facts"

const workspaces = tiers.flatMap(tier => tier.workspaces.map(item => ({ ...item, tier: tier.id })))
const nameOf = (id: string) => workspaces.find(item => item.id === id)?.name ?? id

/** Every workspace is one lane of a stadium. Choosing one lights the lanes it depends on. */
export function WorkspaceExplorer({ children }: { children: ReactNode }) {
	const [selectedId, setSelectedId] = useState("web")
	const selected = workspaces.find(item => item.id === selectedId)!

	const roleOf = (id: string) =>
		id === selectedId ? "selected" : selected.uses.includes(id) ? "used" : "idle"

	return (
		<>
			<div className="relay-arch-copy">
				{children}
				{tiers.map(tier => (
					<div key={tier.id} className="relay-tier" data-tier={tier.id}>
						<h3>{tier.title}</h3>
						<p>{tier.body}</p>
						<div className="relay-tier-list" role="group" aria-label={tier.title}>
							{tier.workspaces.map(item => (
								<button
									key={item.id}
									type="button"
									aria-pressed={item.id === selectedId}
									data-role={roleOf(item.id)}
									onClick={() => setSelectedId(item.id)}
								>
									{item.name}
								</button>
							))}
						</div>
					</div>
				))}
			</div>
			<div className="relay-arch-figure">
				<div className="relay-stage" aria-hidden="true">
					<div className="relay-stage-plane" data-stage>
						{workspaces.map((item, index) => (
							<div
								key={item.id}
								className="relay-ring"
								data-ring={index}
								data-tier={item.tier}
								data-role={roleOf(item.id)}
								style={{ "--ring": index } as CSSProperties}
							/>
						))}
					</div>
				</div>
				<div className="relay-arch-detail" aria-live="polite">
					<p className="relay-arch-path">{selected.path}</p>
					<p>{selected.about}</p>
					<p>
						{selected.uses.length > 0
							? `Depends on ${selected.uses.map(nameOf).join(", ")}.`
							: "Depends on no other workspace."}
					</p>
					<p className="relay-arch-key">
						The orange lane is your choice. The other lit lanes are what it depends on.
					</p>
				</div>
			</div>
		</>
	)
}
