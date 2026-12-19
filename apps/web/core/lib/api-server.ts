import "server-only"

import { createApiClient, type ApiClient } from "@/core/lib/api-client"
import { getCookieHeader } from "@/core/lib/cookie-utils"
import { getForwardedForHeader, getServerApiUrl } from "@/core/lib/server-utils"

/**
 * The typed client for server components and route handlers. It calls the
 * backend at `getServerApiUrl()` (the internal URL when set), forwards the
 * request's cookies and `x-forwarded-for`, and never caches. Create one per
 * request: the headers belong to the request being served.
 */
export async function createServerApiClient(): Promise<ApiClient> {
	const cookie = await getCookieHeader()
	const forwardedFor = await getForwardedForHeader()
	return createApiClient({
		baseUrl: getServerApiUrl,
		cache: "no-store",
		headers: {
			cookie,
			...(forwardedFor ? { "x-forwarded-for": forwardedFor } : {}),
		},
	})
}
