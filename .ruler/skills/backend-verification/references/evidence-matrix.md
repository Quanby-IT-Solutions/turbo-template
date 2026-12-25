# Evidence matrix

Delete the rows that don't apply, or mark them so with the reason.

| Area | Needed when | Check | Result | Command or artifact |
| --- | --- | --- | --- | --- |
| Lint, format, types, build | Always | | | |
| Unit and integration tests | Always | Skips: how many, why | | |
| Refusals and bad input | Any route | 400, 401, 403 or 404, 409, 429 | | |
| Contract compatibility | A contract changed | Additive or breaking; web, backend, Dart | | |
| Access matrix | Ownership, roles, tenants | Every actor and resource pair | | |
| Properties | Parsing, paging, money, permissions, states | Runs, seed, smallest counterexample | | |
| Concurrency | A read decides a write | Rounds, parallel calls, final rows, fails without the lock | | |
| Repeats | Create, pay, reserve, send | Sequential, simultaneous, changed input; effects counted | | |
| Failure injection | Several steps, or a call outside | Which step failed, state after, state after retry | | |
| Migration | Schema of a table with data | Rows, time, locks, old code on new schema, way back | | |
| Performance | A speed claim, or a hot path | Before and after under the same conditions | | |
| Telemetry | New failure mode | Log line, trace or metric seen; nothing sensitive | | |
| Independent review | High risk | Who, what they read, findings fixed or left | | |

Results: passed, failed, skipped, blocked, not applicable. A skip or a block is reported, never counted as a pass.
