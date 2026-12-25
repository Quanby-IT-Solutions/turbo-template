"use client"

import { useState, type ReactNode } from "react"

/**
 * Shortened from the example todos module. The errors are what `pnpm typecheck`
 * printed after renaming the field in the contract.
 */
const legs = [
	{
		id: "contract",
		title: "Define it",
		body: "Zod describes the data. The route, its docs and its types all come from here.",
		file: "packages/contracts/…/todos.schema.ts",
		code: (field: string) => `const baseToDoSchema = z.object({
  id: z.number().int().positive(),
  title: z.string().min(1).max(255),
  ${field}: z.boolean().default(false),
})`,
		marked: "field",
		error: null,
	},
	{
		id: "backend",
		title: "Implement it",
		body: "The NestJS service receives input that is already checked and typed.",
		file: "apps/backend/…/todos.service.ts",
		code: () => `await db.insert(todos).values({
  title: payload.title,
  completed: payload.completed ?? false,
  authorId,
})`,
		marked: "completed: payload.completed",
		error: "TS2339: Property 'completed' does not exist",
	},
	{
		id: "web",
		title: "Call it",
		body: "The web client knows every route, input and answer without a generated file.",
		file: "apps/web/…/todos.hooks.ts",
		code: () => `api.example.todo.create(
  { title, completed },
  { context: { headers } }
)`,
		marked: "{ title, completed }",
		error: "TS2353: 'completed' does not exist in type",
	},
] as const

export function ContractBaton({ children }: { children: ReactNode }) {
	const [isRenamed, setIsRenamed] = useState(false)

	return (
		<>
			<div className="relay-contract-intro">
				<div>{children}</div>
				<div className="relay-contract-try">
					<button
						type="button"
						role="switch"
						aria-checked={isRenamed}
						className="relay-switch"
						onClick={() => setIsRenamed(value => !value)}
					>
						<span className="relay-switch-track" aria-hidden="true" />
						<span>
							Rename <code>completed</code> to <code>done</code>
						</span>
					</button>
					<div aria-live="polite" className="relay-contract-result">
						{isRenamed ? (
							<ul>
								<li>API: todos.service.ts fails</li>
								<li>Web: todos.hooks.ts fails</li>
							</ul>
						) : (
							<p>Change one field and see who notices.</p>
						)}
					</div>
				</div>
			</div>
			<div className="relay-baton-view" data-baton-view>
				<div className="relay-big-baton" data-big-baton data-renamed={isRenamed}>
					{legs.map(leg => (
						<article key={leg.id} className="relay-leg" data-leg={leg.id}>
							<div>
								<h3>{leg.title}</h3>
								<p>{leg.body}</p>
							</div>
							<figure>
								<figcaption>{leg.file}</figcaption>
								<pre>
									<code>
										<CodeLines
											code={leg.code(isRenamed ? "done" : "completed")}
											marked={leg.marked === "field" ? "z.boolean" : leg.marked}
											tone={isRenamed ? (leg.error ? "error" : "changed") : null}
										/>
									</code>
								</pre>
								<p className="relay-leg-result" data-failed={isRenamed && leg.error !== null}>
									{isRenamed && leg.error ? leg.error : "No type errors"}
								</p>
							</figure>
						</article>
					))}
					<p className="relay-leg-mobile">
						Flutter runs its own leg. It reads the same API, but its Dart models are written by
						hand, so a changed route means a changed model.
					</p>
				</div>
			</div>
		</>
	)
}

function CodeLines({
	code,
	marked,
	tone,
}: {
	code: string
	marked: string
	tone: "error" | "changed" | null
}) {
	return code.split("\n").map(line => (
		<span key={line} className="relay-code-line" data-tone={line.includes(marked) ? tone : null}>
			{line}
			{"\n"}
		</span>
	))
}
