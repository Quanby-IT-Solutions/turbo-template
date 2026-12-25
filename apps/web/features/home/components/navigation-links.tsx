import type { Route } from "next"
import Link from "next/link"

import { getApiUrl } from "@/core/lib/utils"

/** The running app's own pages. */
export function NavigationLinks() {
	return (
		<nav aria-label="App" className="relay-app-links">
			<ul>
				<li>
					<Link href={`${getApiUrl()}/docs` as Route} target="_blank">
						API Docs
					</Link>
				</li>
				<li>
					<Link href="/dashboard">Dashboard</Link>
				</li>
				<li>
					<Link href="/examples/todos">Todos</Link>
				</li>
				<li>
					<Link href="/session">Session</Link>
				</li>
			</ul>
		</nav>
	)
}
