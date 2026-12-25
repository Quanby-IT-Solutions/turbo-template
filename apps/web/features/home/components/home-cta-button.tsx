"use client"

import type { Route } from "next"
import Link from "next/link"

import { useSignOutMutation } from "@/features/auth/api/session.hooks"

interface HomeCtaButtonProps {
	href: string
	isLoggedIn: boolean
}

/**
 * The session control in the home page header.
 *
 * Note: the server page (`app/(home)/page.tsx`) already knows whether the user
 * is logged in. We accept `isLoggedIn` as a prop to avoid client-side session
 * flicker on first paint.
 */
export function HomeCtaButton({ href, isLoggedIn }: HomeCtaButtonProps) {
	const signOutMutation = useSignOutMutation()

	if (isLoggedIn) {
		return (
			<button
				type="button"
				className="relay-session"
				onClick={() => signOutMutation.mutate()}
				disabled={signOutMutation.isPending}
			>
				{signOutMutation.isPending ? "Logging out..." : "Logout"}
			</button>
		)
	}

	return (
		<Link href={href as Route} className="relay-session">
			Login
		</Link>
	)
}
