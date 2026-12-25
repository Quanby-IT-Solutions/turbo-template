# Backend engineering standards

What we expect of backend changes, and where the details are. `backend-engineering-quality` has the workflow for agents. Rules marked **Enforced** in `.ruler/backend-rules.md` are checked by lint or tests and are not repeated here.

## Standards

- **Contract**: starts in `packages/contracts`. Additive by default; a breaking change names the clients it breaks and how they move. Flutter models are changed by hand.
- **Data**: what must always be true is a constraint in the database. Migrations are reviewed in their own commit, with a way back.
- **Access**: one marker per route, ownership and tenant in the query, 404 for someone else's row. Ending a session works on the next request; removing a role does too, except when clearing the cache fails or loses a race; then it takes up to 60 seconds.
- **Repeats and races**: written down for anything that creates, pays, reserves or sends. A lock or constraint closes the race, and a test fails without it.
- **Failure**: every call out has a time limit. The state after a crash is known, and something repairs it.
- **Speed**: measured before and after, under the same conditions.
- **Operation**: a failure can be found from a request id. No secrets or personal data in logs, traces or metric labels.

## Risk decides the effort

| Risk   | Examples                                                                                     | Needs                                                                            |
| ------ | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Low    | An optional field, a health check, a refactor under tests                                    | The normal checks                                                                |
| Medium | A new table, an endpoint with ownership, a cache                                             | The above, plus access and failure tests                                         |
| High   | Money, permissions, tenants, concurrency, migrations of tables with data, breaking contracts | The above, plus a brief before, the matching evidence, and an independent review |

## Words that need evidence

Don't write race-safe, secure, idempotent, faster, zero-downtime, production-ready or OWASP-compliant. Write what was run and what happened. Results are passed, failed, skipped, blocked or not applicable, and a skipped database test is not a pass.

## Known gaps

Facts about the template on 2026-12-25, not tasks to do on the side:

- `IdempotencyInterceptor` holds one pooled connection while its handler takes another. The pool has 10 and no wait limit, so ten such requests at the same moment block every query in that process. It also doesn't compare the input, and the handler commits before the answer is stored. Fine for a double click; not for payments.
- While mail is down, resending a verification answers 500 for an existing unverified account and 200 for an unknown address, which reveals that the account exists.
- API routes accept form bodies as well as JSON. `SameSite=Lax` is their only protection against forged requests, and it doesn't cover sibling subdomains.
- A permission read that started before a role was removed can be cached after it, and the clear itself can fail. Either way the old answer lasts up to 60 seconds.
- `todos.author_id` and `tickets.author_id` have no index.
- Scheduled cleanup runs on every instance. There is no queue and no outbox.
- No tenants and no row-level security.
- OpenTelemetry is off by default, and no service objectives are set.

## Decisions for a project

Ask a person. Leave a question open rather than inventing an answer.

| Decision      | Question                                                              |
| ------------- | --------------------------------------------------------------------- |
| Objectives    | Which operations matter, how fast and how reliable, over what period? |
| Data          | What must never be lost, and how much time may a restore take?        |
| Tenants       | Are customers separated by row, by schema or by database?             |
| Compatibility | How long do old web tabs and mobile versions have to work?            |
| Money         | Which currencies, which rounding, and who reconciles?                 |
| Operation     | Who is told when it fails, and what may they change in production?    |

## Later

Comparing agents with and without these skills on fixed tasks, security scanners and mutation testing are separate, approved work.
