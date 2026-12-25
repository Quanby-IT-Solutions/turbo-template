import { getSession, SessionUnavailableError } from "@/services/better-auth/auth-server"
import { LandingPage } from "@/features/home/components/landing-page"

export default async function Home() {
	let session: Awaited<ReturnType<typeof getSession>> = null
	try {
		session = await getSession()
	} catch (error) {
		if (!(error instanceof SessionUnavailableError)) throw error
	}

	return <LandingPage name={session?.user.name ?? null} />
}
