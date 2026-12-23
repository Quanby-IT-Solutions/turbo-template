"use client"

import { useMutation } from "@tanstack/react-query"

import type { CreateTicketInput, Ticket } from "@repo/contracts"

import { api } from "@/core/lib/api-client"
import type { ApiError } from "@/core/lib/api-error"

/**
 * Submit a support ticket.
 *
 * Submission is deliberately open to anonymous callers. Ticket
 * reads stay gated on `users:read`, not writes, because a support form nobody can reach
 * without an account is not a support form. `credentials: "include"` is still
 * sent so that a signed-in submitter gets `authorId` recorded server-side.
 * The client never sends an author itself.
 *
 * No cache invalidation on success: the submitter cannot read the ticket list
 * (that needs `users:read`), so there is no query of theirs to refresh.
 */
export function useSubmitTicketMutation() {
	return useMutation<Ticket, ApiError, CreateTicketInput>({
		mutationFn: payload => api.ticket.submit(payload),
	})
}

// Temporary: makes the Evidence workflow run. Removed before merge.
