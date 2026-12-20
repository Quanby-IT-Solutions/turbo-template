"use client"

import * as React from "react"

import { useSubscription } from "@/core/hooks/use-subscription"

export interface BeforeInstallPromptEvent extends Event {
	prompt(): Promise<void>
	userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>
}

/**
 * Listen for the browser's install prompt and for the app being installed or
 * opened standalone. Returns the cleanup.
 */
export function subscribeInstallPrompt({
	onInstalledChange,
	onPrompt,
}: {
	onInstalledChange: (installed: boolean) => void
	onPrompt: (event: BeforeInstallPromptEvent | null) => void
}): () => void {
	const standaloneQuery = window.matchMedia("(display-mode: standalone)")

	onInstalledChange(standaloneQuery.matches)

	const handleDisplayModeChange = (event: MediaQueryListEvent) => {
		onInstalledChange(event.matches)
	}

	const handleBeforeInstallPrompt = (event: Event) => {
		event.preventDefault()
		onPrompt(event as BeforeInstallPromptEvent)
	}

	const handleAppInstalled = () => {
		onInstalledChange(true)
		onPrompt(null)
	}

	standaloneQuery.addEventListener("change", handleDisplayModeChange)
	window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt)
	window.addEventListener("appinstalled", handleAppInstalled)

	return () => {
		standaloneQuery.removeEventListener("change", handleDisplayModeChange)
		window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt)
		window.removeEventListener("appinstalled", handleAppInstalled)
	}
}

export function useInstallPrompt() {
	const [deferredPrompt, setDeferredPrompt] = React.useState<BeforeInstallPromptEvent | null>(null)
	const [isInstalled, setIsInstalled] = React.useState(false)

	useSubscription(() =>
		subscribeInstallPrompt({ onInstalledChange: setIsInstalled, onPrompt: setDeferredPrompt })
	)

	const canInstall = deferredPrompt !== null && !isInstalled

	const promptInstall = async () => {
		if (!deferredPrompt) {
			return
		}

		await deferredPrompt.prompt()
		await deferredPrompt.userChoice
		setDeferredPrompt(null)
	}

	return { canInstall, promptInstall }
}
