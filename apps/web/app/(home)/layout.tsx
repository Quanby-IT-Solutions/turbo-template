import { CacheIdentity } from "@/services/tanstack-query/cache-identity"

export default function HomeLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	return (
		<>
			{/* Scope the persisted cache to this user before anything reads it.
			    Both routes under this layout already resolve a session of their own,
			    so this adds no request and costs no static route. */}
			<CacheIdentity />
			{children}
		</>
	)
}
