"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type { CreateRoleInput, PermissionName, UpdateRoleRequest } from "@repo/contracts"

import { api } from "@/core/lib/api-client"

export const rbacKeys = {
	roles: ["rbac", "roles"] as const,
	permissions: ["rbac", "permissions"] as const,
	users: ["rbac", "users"] as const,
	auditLog: ["rbac", "audit-log"] as const,
}

// ---------------------------------------------------------------- queries
export function useRolesQuery() {
	return useQuery({
		queryKey: rbacKeys.roles,
		queryFn: () => api.rbac.roles.list(),
	})
}

export function usePermissionsQuery() {
	return useQuery({
		queryKey: rbacKeys.permissions,
		queryFn: () => api.rbac.permissions.list(),
		staleTime: 5 * 60 * 1000,
	})
}

export function useUsersQuery() {
	return useQuery({
		queryKey: rbacKeys.users,
		queryFn: () => api.rbac.users.list(),
	})
}

/**
 * Privileged-mutation audit trail. Read-only: there is no
 * corresponding mutation hook, and none should be added.
 *
 * Note the `rbac` key root — the persistence allowlist already excludes it,
 * so these entries (which name actors and targets) never reach IndexedDB.
 */
export function useAuditLogQuery(limit = 50) {
	return useQuery({
		queryKey: [...rbacKeys.auditLog, limit],
		queryFn: () => api.rbac.audit.list({ limit }),
	})
}

// -------------------------------------------------------------- mutations
export function useCreateRoleMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (payload: CreateRoleInput) => api.rbac.roles.create(payload),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: rbacKeys.roles }),
	})
}

export function useUpdateRoleMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (payload: UpdateRoleRequest) => api.rbac.roles.update(payload),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: rbacKeys.roles }),
	})
}

export function useSetRolePermissionsMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: ({ id, permissions }: { id: number; permissions: PermissionName[] }) =>
			api.rbac.roles.setPermissions({ id, permissions }),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: rbacKeys.roles }),
	})
}

export function useDeleteRoleMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: (id: number) => api.rbac.roles.delete({ id }),
		onSuccess: () => queryClient.invalidateQueries({ queryKey: rbacKeys.roles }),
	})
}

export function useAssignRoleMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: ({ userId, roleName }: { userId: string; roleName: string }) =>
			api.rbac.users.assignRole({ userId, roleName }),
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: rbacKeys.users })
			void queryClient.invalidateQueries({ queryKey: rbacKeys.roles })
		},
	})
}

export function useRemoveRoleMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: ({ userId, roleName }: { userId: string; roleName: string }) =>
			api.rbac.users.removeRole({ userId, roleName }),
		onSuccess: () => {
			void queryClient.invalidateQueries({ queryKey: rbacKeys.users })
			void queryClient.invalidateQueries({ queryKey: rbacKeys.roles })
		},
	})
}
