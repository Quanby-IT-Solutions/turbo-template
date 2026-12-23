import { AnalyticsIdentityStamp } from "@/services/analytics/analytics-identity-stamp"
import { LoginForm } from "@/features/auth/login/components/login-form"
import { SeededRegression } from "@/features/auth/login/components/seeded-regression"

export default function LoginPage() {
	return (
		<section className="flex flex-1 flex-col items-center justify-center">
			{/* Signed out: clears a previous user's PostHog identity. */}
			<AnalyticsIdentityStamp userId={null} />
			<LoginForm className="w-full" />
			<SeededRegression />
		</section>
	)
}
