export type Account = { email: string; password: string }

const ATTEMPTS = 3

/** The session cookies for an account. Waits out the sign-in rate limit. */
export async function signIn(
	apiUrl: string,
	webUrl: string,
	account: Account
): Promise<{ name: string; value: string }[]> {
	for (let attempt = 1; ; attempt++) {
		const response = await fetch(`${apiUrl}/v1/auth/sign-in/email`, {
			method: "POST",
			headers: { "content-type": "application/json", "origin": new URL(webUrl).origin },
			body: JSON.stringify(account),
		})
		if (response.status === 429 && attempt < ATTEMPTS) {
			const seconds = Number(response.headers.get("x-retry-after")) || 10
			await new Promise(resolve => setTimeout(resolve, seconds * 1000))
			continue
		}
		if (!response.ok) throw new Error(`Sign-in for ${account.email} answered ${response.status}`)
		return response.headers.getSetCookie().map(header => {
			const [pair = ""] = header.split(";")
			const at = pair.indexOf("=")
			return { name: pair.slice(0, at), value: pair.slice(at + 1) }
		})
	}
}
