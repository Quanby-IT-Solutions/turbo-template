import "server-only"

import { cache } from "react"

import { MePermissionsSchema, type MePermissions } from "@repo/contracts"

import { createServerApiClient } from "@/core/lib/api-server"

type AccessErrorReason = "request-failed" | "invalid-response"

export type AccessResult =
	| ({ status: "loaded" } & MePermissions)
	| {
			status: "error"
			roles: []
			permissions: []
			error: AccessErrorReason
	  }

function accessError(error: AccessErrorReason): AccessResult {
	return {
		status: "error",
		roles: [],
		permissions: [],
		error,
	}
}

export const getAccess = cache(async (): Promise<AccessResult> => {
	try {
		const api = await createServerApiClient()
		const permissions: unknown = await api.me.permissions().catch(() => undefined)

		if (permissions === undefined) {
			return accessError("request-failed")
		}

		const parsed = MePermissionsSchema.safeParse(permissions)

		if (!parsed.success) {
			return accessError("invalid-response")
		}

		return {
			status: "loaded",
			...parsed.data,
		}
	} catch {
		return accessError("request-failed")
	}
})
