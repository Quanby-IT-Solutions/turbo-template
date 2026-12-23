# Offline and paused todo writes

The life of a queued write, as implemented in `apps/web`. A write is paused when
the client is offline, or when a retry is due while the tab is hidden.

```mermaid
stateDiagram-v2
    [*] --> Stamped: T1 mutate
    Stamped --> Sending: T2 online
    Stamped --> Paused: T3 offline
    Sending --> Paused: T4 retry blocked
    Paused --> Sending: T5 focus or reconnect (no identity check)
    Paused --> OnDisk: T6 persist
    OnDisk --> Restored: T7 reload
    Restored --> Discarded: T8 other identity
    Restored --> Sending: T9 same or no identity
    Restored --> Paused: T13 reload while offline
    Stamped --> Purged: T14 user changes in this tab
    Paused --> Purged: T14 user changes in this tab
    Sending --> Done: T10 success
    Sending --> Failed: T11 error
    Stamped --> Purged: T12 sign-out
    Paused --> Purged: T12 sign-out
    OnDisk --> Purged: T12 sign-out
    Discarded --> [*]
    Done --> [*]
    Failed --> [*]
    Purged --> [*]
```

## Transitions

Paths are under `apps/web/` unless they start with `packages/`. A quoted string
is a test name.

| ID | Transition | Code | Test |
|---|---|---|---|
| T1 | Stamped with the identity | `stampIdentity` in `services/tanstack-query/paused-mutation-identity.ts` | "records who queued the mutation", "stamps the hashed identity, never the raw user id" |
| T2 | Sent while online | `registerTodosMutationDefaults` in `features/todos/api/todos.hooks.ts` | Browser only, in `packages/e2e-web/tests/authenticated.spec.ts`: "can create, complete, and delete a todo", "keeps its list, its alerts and a clean console" |
| T3 | Paused while offline | TanStack Query | **None** |
| T4 | Paused between retries | TanStack Query, `retryUnlessAuth` | **None** |
| T5 | Resumed in the same page | TanStack `QueryClient.mount` | **None**, and **no identity check** |
| T6 | Written to the identity's bucket | `shouldDehydrateMutation`, `createIdentityScopedStorage` | "keeps paused mutations in the shared persist options", "writes under a key that includes the current identity" |
| T7 | Restored after a reload | `QueryProvider` in `services/tanstack-query/provider.tsx` | Storage only: "does not hand user A's snapshot to user B". **Provider untested** |
| T8 | Another identity's write dropped | `discardForeignPausedMutations` | "removes another identity's queued writes and reports the count". **The call in `onSuccess` is untested** |
| T9 | Own write replayed | `resumePausedMutations` in `onSuccess` | `belongsToCurrentIdentity`: "accepts a mutation queued by the current user". **Replay untested** |
| T10 | Success | `onSettled` | Browser only, as T2, and "created todo persists after reload" |
| T11 | Failure: rollback and banner | `handleTodoMutationError`, `useTodoReplayErrors` | **None** |
| T12 | Sign-out clears memory, then disk | `useSignOutMutation`, `purgePersistedCache` | "clears memory, then disk, then navigates", "queryClient.clear() empties the mutation cache too", "deletes every cache bucket, including one left by a crashed session", "sign-out purges every persisted cache entry from IndexedDB" |
| T13 | Stays paused after an offline reload | `resumePausedMutations` | **None** |
| T14 | Cleared when one signed-in user replaces another | `CacheIdentityStamp` | **None** |

Not drawn because no code does it:

- **Sign-out or sign-in in another tab** does not clear or re-check this tab's queue.
- **Session expiry** does not purge. The replay fails with 401 and shows a banner.
- **A request already in flight** at sign-out is not cancelled by clearing the cache.

## Findings

**1. A queued write can be sent as another user.** The identity check runs only
after a restore from disk (T8). A page that stays loaded resumes through T5.

1. A adds a todo, the request fails, and A switches tab before the retry.
2. In the second tab A signs out and B signs in.
3. A's tab is shown again. The write is sent with B's cookie and saved as B's.

Reproduced in Chrome 159 against a local build. Tab switching was simulated by
overriding `document.visibilityState`, because automation keeps pages visible.
If the second tab loads the todo page before signing out, it also restores and
sends A's write, so both A and B get the todo.

**Suggested fix:** have the server decide. Send the stamp with the write and
reject it when it does not match the session user. A browser-side check is not
enough: `belongsToCurrentIdentity` reads `localStorage`, which sign-in does not
write, so after an expired session it can still name the previous user. The
rejected write should be dropped without retries and without a banner shown to
the other user.

**2. Untested transitions:** T3, T4, T5, T11, T13, T14, and the provider wiring
for T7 to T9.

**3. Unstamped writes are replayed as the current user** by design, to keep
writes queued before stamping existed.

## Decisions

| Artifact | Decision | Reason |
|---|---|---|
| TLA+ model | Keep as docs, run by hand with `check.sh`. No CI job. | It checks a design and cannot see a code change. A concurrency test guards the code. |
| Statechart and table | Keep as docs. No CI test table. | Most gaps have no test to list yet. Revisit once finding 1 is fixed with tests. |
| Diagram format | Plain Mermaid. No XState, no pstack. | Renders on GitHub with no dependency. XState would mean restating logic that TanStack Query owns. pstack's statechart skill starts from a TLA+ or Lean model, and this flow has none. |

Change this page when the replay, persistence or sign-out code changes.
