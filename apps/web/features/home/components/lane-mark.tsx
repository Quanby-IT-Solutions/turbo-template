/** The corner of the track with the baton on it: the same mark as the mobile app icon. */
export function LaneMark({ className }: { className?: string }) {
	return (
		<svg viewBox="0 0 32 32" className={className} aria-hidden="true" fill="none">
			<g stroke="currentColor" strokeWidth="1.75">
				<path d="M0 5h12a15 15 0 0 1 15 15v12" />
				<path d="M0 11.5h12a8.5 8.5 0 0 1 8.5 8.5v12" />
				<path d="M0 18h12a2 2 0 0 1 2 2v12" />
			</g>
			<path
				d="M4 8.25h8A11.75 11.75 0 0 1 23.2 16.5"
				stroke="var(--baton)"
				strokeWidth="4.5"
				strokeLinecap="round"
			/>
		</svg>
	)
}
