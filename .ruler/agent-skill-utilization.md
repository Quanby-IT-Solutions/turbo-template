---
description: Always utilize project custom agents and skills for implementation tasks
globs: ["**/*"]
alwaysApply: true
---

# Agent & Skill Utilization Rule

## Rule: Always Use Matching Agents and Skills

**Not enforceable** — Load the relevant skills before implementation, debugging, or review, and delegate substantial work to the matching agent below. For backend work, start with `backend-engineering-quality`; it sizes the risk and names the other backend skills to load, so don't load them all. A one-line fix that doesn't touch access, a query filter, a lock, a transaction, the schema or a contract needs only the NestJS or oRPC skill. Load both Next.js and Tailwind for frontend features. For web UI, start with `frontend-design-quality`; it names the other design skills to load, so don't load them all. For web motion beyond a simple transition, load `creative-motion`; it names the GSAP and motion-craft skills to load. For Flutter UI, start with `mobile-design-quality`; it names the mobile skills to load, and web design and motion skills don't apply. A logic-only Dart fix needs `flutter-ui-architecture` at most. Don't load design or motion skills for backend, contract or infrastructure work, or backend skills for a change that stays in web or mobile UI. Other choices depend on scope.

### Skills (`.claude/skills/`)

| Skill | Trigger |
|-------|---------|
| `backend-engineering-quality` | Start here for backend work: risk, which backend skill to load, definition of done |
| `database-engineering` | Constraints, indexes, slow queries, races, transactions, safe migrations |
| `backend-security-review` | Threat modeling and review: ownership, roles, tenants, sessions, input |
| `backend-reliability` | Repeated or concurrent requests, idempotency, retries, jobs, money and stock |
| `backend-performance` | Slow or resource-hungry API code: measure, find the limit, fix, measure again |
| `backend-verification` | Which evidence a backend claim needs, and reporting it honestly |
| `supabase-postgres-best-practices` | PostgreSQL rules with SQL examples, chosen by `database-engineering` |
| `property-based-testing` | Rules that hold for every input, with fast-check |
| `drizzle-postgres` | Database schema, migrations, queries, relations |
| `orpc-contracts` | API endpoints, Zod schemas, contract definitions |
| `nestjs-framework` | NestJS modules, controllers, services, guards |
| `better-auth` | Authentication, sessions, OAuth, auth guards |
| `nextjs-app-router` | Pages, layouts, route handlers, RSC |
| `tailwind-shadcn` | Styling, UI components, themes |
| `tanstack-query-orpc` | Data fetching hooks, cache, prefetching |
| `turborepo-monorepo` | Workspace config, package management |
| `docker-deployment` | Dockerfiles, docker-compose, images, BuildKit cache/secret mounts |
| `ci-cd-pipelines` | GitHub Actions, deployment pipelines |
| `aws-infrastructure` | EC2, ALB, ASG, SSM Parameter Store, ECR deploys |
| `nginx-proxy` | Reverse proxy, single-port routing, TLS, upstreams |
| `testing-strategies` | Unit tests, E2E tests, mocking, coverage floors |
| `error-handling-logging` | Exception filters, logging, observability |
| `observability-sentry` | Sentry, crash reporting, monitoring, DSN/scrubbing |
| `mobile-store-release` | iOS privacy manifest, Play Data Safety, store submission, rejections |
| `redis-caching` | Redis, throttle counters, RBAC permission cache |
| `security-hardening` | Auth, CORS, input validation, secrets |
| `ticket-to-pr-flow` | Tickets, Linear/GitHub Issues, auto-draft PRs |
| `vercel-react-best-practices` | React/Next.js performance patterns |
| `web-design-guidelines` | UI review, accessibility, UX audit |
| `frontend-design-quality` | Start here for any web UI work: design direction, which design skill to load, definition of done |
| `frontend-browser-review` | Browser evidence before finishing a visible web change |
| `impeccable` | Refining, critiquing, auditing and polishing UI |
| `frontend-design` | A new visual concept, mostly marketing pages |
| `ui-ux-pro-max` | On-demand design research: palettes, fonts, charts, UX rules |
| `vercel-composition-patterns` | React component APIs, compound components, boolean props |
| `playwright-cli` | Interactive browser inspection |
| `creative-motion` | Start here for web motion: scroll storytelling, pinning, parallax, timelines, GSAP, cinematic pages |
| `motion-browser-review` | Browser evidence that motion works, reverses, cleans up and respects reduced motion |
| `gsap-core`, `gsap-timeline`, `gsap-scrolltrigger`, `gsap-react`, `gsap-performance`, `gsap-plugins`, `gsap-utils` | GSAP reference, chosen by `creative-motion` |
| `animate`, `choreograph`, `animation-performance`, `find-animation-opportunities`, `remove-animations`, `improve-animations`, `animation-vocabulary`, `gestures` | Motion craft for the web, chosen by `creative-motion` |
| `mobile-design-quality` | Start here for any Flutter UI work: brief, direction, which mobile skill to load, definition of done |
| `flutter-ui-architecture` | Flutter features, widgets, Riverpod 3, GoRouter, Freezed, theming |
| `flutter-adaptive-accessibility` | Tablets, foldables, insets, large text, semantics, TalkBack and VoiceOver |
| `flutter-motion` | Native Flutter animation, scroll effects, gestures, reduced motion |
| `flutter-performance` | Flutter jank, slow lists, startup, memory, profile mode |
| `flutter-device-review` | Flutter widget, golden and integration tests, emulator and device evidence |
| `flutter-fix-layout-issues` | Flutter layout exceptions: overflow, unbounded constraints |
| `review-animations` | Only when a person types `/review-animations` |

### Agents (`.claude/agents/`)

| Agent | Use For |
|-------|---------|
| `backend-developer` | NestJS backend work, oRPC endpoints, Drizzle schema, queries, reliability and performance, including planning it |
| `web-frontend-developer` | Next.js frontend, React components, TanStack Query, web motion |
| `fullstack-developer` | Cross-layer tasks spanning backend + frontend |
| `flutter-expert` | Flutter app development, mobile UI and native motion |
| `code-reviewer` | Code reviews and quality checks |
| `devops-infra` | Infrastructure, deployment, CI/CD |
