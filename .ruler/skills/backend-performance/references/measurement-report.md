# Measurement report

Fill in "before", change one thing, fill in "after". A blank cell is honest; a guess is not.

| | Before | After |
| --- | --- | --- |
| Commit | | |
| Operation and target | | |
| Build and settings that matter | | |
| Machine, Node.js and PostgreSQL versions | | |
| Data: rows per table, how it was made | | |
| Load: users at once, request mix, duration, runs | | |
| Cache: cold or warm | | |
| p50 / p95 / p99 | | |
| Requests per second | | |
| Errors and timeouts | | |
| CPU, memory, event loop delay | | |
| Database: queries per request, buffers, pool waiting | | |
| Results still correct, checked by | | |

**Cause:** what the profile, trace or plan showed, with the file.

**Trade-off:** what got worse or more complicated.

**Limits:** what this doesn't show, such as a different data size, real traffic, a cold start or several instances.

Keep raw output under `.artifacts/performance/`, which git ignores. No real user data.
