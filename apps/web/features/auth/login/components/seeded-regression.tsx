"use client"

import * as Charts from "recharts"

// Temporary: proves the performance gate fails. Reverted in the next commit.
const until = performance.now() + 600
while (performance.now() < until) {
	/* block the main thread */
}

export function SeededRegression() {
	return <p hidden>{Object.values(Charts).length}</p>
}
