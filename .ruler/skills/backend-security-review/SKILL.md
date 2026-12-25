---
name: backend-security-review
description: Security design and review for API, data access, authentication and authorization code in this repository. Use when a change touches roles, permissions, ownership, tenants, sessions, user input, files, webhooks, outgoing requests, secrets or personal data, and when asked to review, threat-model or audit backend code. Not for scanning external systems or for certification.
---

# Backend security review

`security-hardening` describes the controls this repository has. This skill checks whether a change uses them, and what they miss.

It uses [OWASP ASVS 5.0.0](https://asvs.owasp.org/) and the [API Security Top 10 (2023)](https://owasp.org/API-Security/editions/2023/en/0x11-t10/) as lists of questions. Finishing a review does not make anything compliant or certified. Never say it does.

Test only local or throwaway systems, with made-up data. Anything external, shared or in production needs the owner's written permission.

## 1. Who, what, whose

For any change to access, fill in a matrix before reading code. One row per combination that must differ:

| Actor | Action | Resource | Expected |
| --- | --- | --- | --- |
| signed out | read | any todo | 401 |
| user A | read | A's todo | 200 |
| user A | read, update, delete | B's todo | 404, and nothing changes |
| Admin | read | B's todo | 404. Todos are personal, admins included |
| staff role | read | another kind of resource | decide, and write it down |
| user of tenant 1 | list | tenant 2 | an empty result, not an error with details |

Then look for the ways around it: lists, search, counts, nested and included objects, exports, bulk routes, jobs, caches, file links, error messages, and ids sent in the body.

## 2. How access works here

- Every route has exactly one marker. `@Authenticated()` says who may call, not whose rows they get.
- **Ownership goes in the `where` clause**, for reads and writes. Fetching a row and then comparing leaves a gap, and the next method forgets it.
- Answer 404 for a row that isn't theirs, so its existence stays private.
- The user's id comes from the session. An `authorId`, `role` or `tenantId` in the input is an attack until proven otherwise.
- `@RequirePermissions` is about what a role may do. It never replaces an ownership check.
- The database has no row-level security, and the template has no tenants. A project that adds them needs the tenant on every table, query, cache key, unique constraint and job. Consider row-level security as a second layer, set per transaction, because the pool shares connections.

## 3. Walk the change

Use the parts of [references/threat-checklist.md](references/threat-checklist.md) that apply, and say which don't.

## 4. Prove it

Each rule in the matrix gets a test against the real route and database. Assert the status **and** that the other person's row is unchanged. `todos-ownership.spec.ts` is the model. `contract-access.e2e-spec.ts` only shows that each marker is enforced.

## 5. Report findings

| Field | Content |
| --- | --- |
| Severity | Critical, high, medium or low, from impact and how easy it is |
| Where | `file:line` |
| Evidence | The request, or the path from input to effect. Say "read in code" or "reproduced" |
| Impact | What someone gains, in plain words |
| Fix | The smallest change that removes it |
| Check | The test that fails before the fix and passes after |

List what you reviewed and found sound, and what you didn't look at. No findings is a valid result; an empty "looks secure" is not. Keep real secrets and personal data out of the report.
