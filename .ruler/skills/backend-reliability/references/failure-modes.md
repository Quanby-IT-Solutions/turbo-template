# Failure modes

For high-risk operations. One row per step that changes something, in order.

| Step | It fails before | It fails after, and the caller doesn't know | It runs twice | Two at once | Who notices, who repairs |
| --- | --- | --- | --- | --- | --- |
| Reserve stock | Nothing changed | Retry finds the recorded operation | Unique key stops it | Atomic update; the second gets 409 | - |
| Charge the card | Reservation expires | **Unknown.** Ask the provider by our key | Provider's key stops it | Same key | Reconciliation job, alert after 15 minutes |
| Send the receipt | Outbox row stays | Sent twice at worst | Harmless | `skipLocked` | Attempts limit, then set aside |

Then answer:

- **States.** Write the operation as states, such as `pending`, `succeeded`, `failed`, `unknown`. Which changes are allowed? Enforce them in the `where` clause: `where id = ? and status = 'pending'`.
- **Undo.** Which steps can be reversed, by what, and which can't?
- **Stuck.** What finds a `pending` that never moved, and after how long?
- **Money.** Integer minor units or `numeric`, currency stored beside it, rounding in one place, and totals that can be recomputed from the entries.
- **Order.** What if the second event arrives before the first?
- **Clock.** Which decisions depend on time, and whose clock?

If a cell says "can't happen", say what prevents it.
