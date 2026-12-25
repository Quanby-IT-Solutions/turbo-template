type PointerHandlers = {
	/** The pointer's place in the area: -1 to 1 from left to right and top to bottom. */
	onMove: (x: number, y: number) => void
	onLeave: () => void
}

/** Follow a mouse over an area. Returns the cleanup, for the scene to call. */
export function trackPointer(area: HTMLElement, { onMove, onLeave }: PointerHandlers) {
	const move = (event: PointerEvent) => {
		if (event.pointerType !== "mouse") return
		const box = area.getBoundingClientRect()
		onMove(
			((event.clientX - box.left) / box.width) * 2 - 1,
			((event.clientY - box.top) / box.height) * 2 - 1
		)
	}
	area.addEventListener("pointermove", move)
	area.addEventListener("pointerleave", onLeave)
	return () => {
		area.removeEventListener("pointermove", move)
		area.removeEventListener("pointerleave", onLeave)
	}
}
