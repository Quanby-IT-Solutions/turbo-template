# Threat checklist

Pick the sections the change touches. The code in the first column is the OWASP API Security 2023 entry.

| Area | Ask |
| --- | --- |
| **Objects** (API1) | Can I reach a row by guessing its id? Through a list, a filter, an include, an export? |
| **Sessions** (API2) | Do sign-out and a password change work on the next request? Cookie caching is off so that they do. A removed role depends on the permission cache: it is cleared after the commit, and if that fails or loses a race the old answer lasts up to 60 seconds |
| **Fields** (API3) | Can the input set a field it shouldn't? Does the output include one it shouldn't? The contract is the list: use `.pick()`, not the whole row |
| **Cost** (API4) | Is every list, string, array, upload and page size bounded? Can one request start a lot of work or send email? |
| **Functions** (API5) | Does each admin route have its own `@RequirePermissions`? Can someone grant what they don't hold? |
| **Business flow** (API6) | What if it's scripted: coupons, invitations, reservations, sign-ups? What about a negative quantity, a skipped step, or the same step twice? |
| **Outgoing requests** (API7) | Does the server fetch a URL someone supplied? Allow known hosts, resolve and reject private addresses, don't follow redirects, set a timeout |
| **Settings** (API8) | Origins, headers, body limits, docs switch, error bodies. No driver message or stack trace reaches the client |
| **Old routes** (API9) | Is an old version, debug or preview route still reachable? |
| **Other people's APIs** (API10) | Is their answer validated, limited in size and timed out, like any input? |

**Browser requests.** The session is a `SameSite=Lax` cookie, and Better Auth checks origins on its own routes. State never changes on GET. **Every POST also accepts an HTML form body**, not only JSON, so on `/api/v1` routes `Lax` is the only thing that stops a forged request. It doesn't stop a page on a sibling subdomain, which counts as the same site. Check the origin if other people can publish on one.

**OAuth.** Leave state, PKCE and redirect checks to Better Auth. Only link accounts whose email the provider verified.

**Injection.** Drizzle parameterizes values. `sql.raw`, and column or sort names taken from input, don't get that: map them from a fixed list.

**Enumeration and guessing.** Same answer, status and roughly the same time whether or not an account exists. With no Redis configured, limits count per process. When a configured Redis is unreachable, API limits let everything through and sign-in limits count per process. So neither is the only defense for anything that matters.

**Webhooks.** Verify the signature over the raw body with a constant-time comparison, reject old timestamps, record the event id, and expect duplicates and wrong order.

**Files.** Limit size and type by content, choose the stored name yourself, keep them outside the web root, serve them from another origin or as attachments, and check access on every download.

**Secrets and logs.** From validated environment only, never in code, errors, logs, traces or metrics labels. New sensitive fields go in `packages/observability/src/redaction-manifest.json`. A leaked secret is rotated, not just deleted.

**Audit.** Privileged changes are recorded through `AuditService`, in the same transaction. A refusal is recorded **after** the rollback, or the rollback would remove it too.

**Dependencies.** Who maintains it, what it runs on install, its license, and whether it can be avoided. Adding one needs approval.
