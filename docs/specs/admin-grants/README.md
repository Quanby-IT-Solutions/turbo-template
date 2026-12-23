# Admin grant and removal model

`AdminGrants.tla` models concurrent requests that grant or remove the Admin role,
as written in `apps/backend/src/common/rbac/rbac.service.ts`, on PostgreSQL at
READ COMMITTED. It checks a design. It does not read the TypeScript, so a code
change does not change the result.

```bash
TLA2TOOLS=/path/to/tla2tools.jar docs/specs/admin-grants/check.sh
```

## Invariants

| Name | Meaning |
|---|---|
| `AtLeastOneAdmin` | At least one account holds Admin. |
| `NonAdminNeverGrants` | A grant commits only if its actor was Admin when checked. |
| `GrantorStillAdmin` | The actor still holds Admin when the grant commits. |

## Designs and results

Two accounts, one role, two or three concurrent requests.

| Configuration | Design | Result |
|---|---|---|
| `role-lock` | Lock the Admin role row, then read | All three invariants hold (3 requests) |
| `broken-count-outside` | Count without a lock, outside the transaction | **`AtLeastOneAdmin` violated** (the deliberate bug) |
| `row-lock-two-callers` | **Current code** | `AtLeastOneAdmin` and `NonAdminNeverGrants` hold |
| `row-lock-grant-check` | **Current code** | `NonAdminNeverGrants` holds (3 requests) |
| `row-lock-three-callers` | **Current code** | **`AtLeastOneAdmin` violated** |
| `row-lock-stale-grantor` | **Current code** | **`GrantorStillAdmin` violated** |

`NonAdminNeverGrants` holds in every design, because all of them share the same
actor check. It fails only if that check is removed. `GrantorStillAdmin` is the
one that tells the grant designs apart.

Under READ COMMITTED a count inside the transaction is no protection by itself.
Without a lock it behaves like a count outside it.

## Findings in the current code

**1. Zero Admins is reachable with three concurrent requests.**
`SELECT … FOR UPDATE` in `removeRole` only sees rows that existed when the
statement started. Start with one Admin, A. All three requests are made by A.

1. Request 3 (remove Admin from B) starts its locking read and sees only A.
2. Request 1 grants Admin to B and commits.
3. Request 2 removes Admin from A, counts two holders, and commits.
4. Request 3 gets its lock. A's row is gone and B's row is invisible to this
   statement, so the guard sees no holders and no reason to refuse.
5. Request 3's `DELETE` is a new statement. It removes B. No Admin is left.

Replayed on PostgreSQL 17 with the same statements, using `pg_sleep` to widen the
gap between the snapshot and the row lock: 0 Admins remained. Waiting behind
another lock holder does not open that gap, because waiters queue in scan order.
Request 3 has to stall inside its own statement, so without the sleep the window
is very small. The concurrency test in `privilege-guards.spec.ts` uses
two requests, which cannot reach this.

**2. A grant can commit after its actor lost Admin.** `holdsAdmin` reads without
a lock. The result matches "grant first, then removal", so it may be acceptable.

**Suggested fix for 1 and 2:** have every Admin grant and removal first run
`SELECT … FOR UPDATE` on the Admin row in `roles`, and read memberships, including
`holdsAdmin`, in a later statement. That is the `role_lock` design.

**3. The last Admin can delete their own account, with no concurrency at all.**
`user.deleteUser` is enabled in `packages/auth/src/config.ts` with no last-Admin
guard, and `user_roles.user_id` cascades on delete. Checked against a local
backend: one `POST /api/v1/auth/delete-user` took the Admin count from 1 to 0.
The model has no account deletion, and the fix above does not cover it.

**Suggested fix for 3:** a `beforeDelete` guard that refuses to delete the last
Admin, taking the same lock on the Admin role row.

## Not modeled

Account deletion (finding 3), role deletion or rename, the audit log, the permission cache,
and the order in which PostgreSQL takes several row locks (a deadlock aborts one
request, which changes nothing).

Also observed while reading the code: removing the Admin role needs
`users:manage` but not Admin, so a non-Admin can remove Admin from others.
