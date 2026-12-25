"use client"

import { useState } from "react"

import { useTimeout } from "@/core/hooks/use-timeout"

const messages = { idle: "", copied: "Copied", failed: "Select the text to copy it." } as const

export function CopyButton({ text, label }: { text: string; label: string }) {
	const [state, setState] = useState<keyof typeof messages>("idle")
	useTimeout(() => setState("idle"), state === "idle" ? null : 2500)

	const copy = async () => {
		try {
			await navigator.clipboard.writeText(text)
			setState("copied")
		} catch {
			// The clipboard is blocked on plain http and by some browser settings.
			setState("failed")
		}
	}

	return (
		<div className="relay-copy" data-state={state}>
			<span role="status">{messages[state]}</span>
			<button type="button" onClick={() => void copy()}>
				Copy<span className="sr-only"> commands: {label}</span>
			</button>
		</div>
	)
}
