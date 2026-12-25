import { commands, generated } from "../lib/landing-facts"

export function CommandsSection() {
	return (
		<section className="relay-commands" aria-labelledby="commands-title" data-scene="commands">
			<div className="relay-gen">
				<div className="relay-gen-ask">
					<h2 id="commands-title" className="relay-h2">
						One command writes a whole feature
					</h2>
					<p className="relay-gen-command">
						<code>pnpm gen:module notes</code>
					</p>
					<p>
						You get the table, the API, the web hooks and a view, with unit tests. Then you add the
						migration, a page to show it on and a browser test.
					</p>
				</div>
				<div className="relay-gen-files" data-gen>
					<span className="relay-gen-lane" aria-hidden="true">
						<span data-gen-baton />
					</span>
					{generated.map(group => (
						<div key={group.workspace}>
							<h3>{group.workspace}</h3>
							<ul>
								{group.files.map(file => (
									<li key={file} data-gen-file>
										{file}
									</li>
								))}
							</ul>
						</div>
					))}
				</div>
			</div>
			<dl>
				{commands.map(command => (
					<div key={command.run} className="relay-command">
						<dt>
							<code>{command.run}</code>
						</dt>
						<dd>{command.does}</dd>
					</div>
				))}
			</dl>
		</section>
	)
}
