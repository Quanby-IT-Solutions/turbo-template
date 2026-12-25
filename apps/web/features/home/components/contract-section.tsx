import { ContractBaton } from "./contract-baton"

export function ContractSection() {
	return (
		<section
			id="contract"
			className="relay-contract"
			aria-labelledby="contract-title"
			data-scene="contract"
		>
			<div className="relay-contract-hold">
				<ContractBaton>
					<h2 id="contract-title" className="relay-h2">
						The contract is the baton
					</h2>
					<p>
						Describe a route once. The API implements it and the web app calls it, both from the
						same types.
					</p>
				</ContractBaton>
			</div>
		</section>
	)
}
