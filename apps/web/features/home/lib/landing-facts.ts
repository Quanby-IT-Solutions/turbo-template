/**
 * What the landing page states about the repository.
 *
 * `landing-facts.test.ts` compares the names with the repo: workspaces and their
 * dependencies, scripts, versions, agents, skills, CI jobs and setup commands.
 * The sentences are not checked, so read them again when that code changes.
 */

export const REPO_URL = "https://github.com/Quanby-IT-Solutions/turbo-template"
export const USE_TEMPLATE_URL = `${REPO_URL}/generate`

export const sections = [
	{ id: "architecture", label: "Architecture" },
	{ id: "contract", label: "Contract" },
	{ id: "agents", label: "Agents" },
	{ id: "checks", label: "Checks" },
	{ id: "start", label: "Start" },
] as const

export const apps = [
	{
		name: "web",
		title: "Web",
		framework: "Next.js",
		body: "App Router pages with sign-in, a dashboard, user management and an offline fallback already in place.",
		stack: ["React", "Tailwind CSS", "shadcn/ui", "TanStack Query"],
		where: "localhost:3001",
	},
	{
		name: "backend",
		title: "Backend",
		framework: "NestJS",
		body: "A versioned API with sessions, roles and permissions, rate limits and a reference page generated from the contract.",
		stack: ["oRPC", "Better Auth", "Drizzle ORM", "PostgreSQL"],
		where: "localhost:3000/api/v1",
	},
	{
		name: "mobile",
		title: "Mobile",
		framework: "Flutter",
		body: "An Android and iOS app that signs in to the same API, with its own models written in Dart.",
		stack: ["Riverpod", "GoRouter", "Dio", "Freezed"],
		where: "Android and iOS",
	},
] as const

/** `major` is checked against the versions the workspace installs. */
export const stack = [
	[
		{ name: "Next.js", major: "16", dependency: "next" },
		{ name: "NestJS", major: "11", dependency: "@nestjs/core" },
		{ name: "Flutter" },
		{ name: "PostgreSQL" },
	],
	[
		{ name: "TypeScript", major: "5", dependency: "typescript" },
		{ name: "oRPC", major: "1", dependency: "@orpc/contract" },
		{ name: "Zod", major: "4", dependency: "zod" },
		{ name: "Better Auth", major: "1", dependency: "better-auth" },
	],
	[
		{ name: "Drizzle ORM" },
		{ name: "Tailwind CSS", major: "4", dependency: "tailwindcss" },
		{ name: "Turborepo", major: "2", dependency: "turbo" },
		{ name: "Playwright" },
	],
] as const satisfies readonly (readonly {
	name: string
	major?: string
	dependency?: string
}[])[]

export type Workspace = {
	id: string
	name: string
	path: string
	about: string
	/** Direct workspace dependencies, by id. */
	uses: readonly string[]
}

export type Tier = {
	id: "apps" | "packages" | "tooling"
	title: string
	body: string
	workspaces: readonly Workspace[]
}

const presets = ["eslint", "prettier", "typescript"] as const

/** Outermost lane first. */
export const tiers: readonly Tier[] = [
	{
		id: "apps",
		title: "Apps",
		body: "What people use. Apps import packages, never each other.",
		workspaces: [
			{
				id: "mobile",
				name: "mobile",
				path: "apps/mobile",
				about: "Shares no TypeScript. It talks to the API over HTTP.",
				uses: [],
			},
			{
				id: "web",
				name: "web",
				path: "apps/web",
				about: "The Next.js app. Lint keeps server-only packages out of the browser.",
				uses: ["contracts", "auth", "observability", ...presets],
			},
			{
				id: "backend",
				name: "backend",
				path: "apps/backend",
				about: "The NestJS API, and the only app that reaches the database.",
				uses: ["contracts", "auth", "db", "observability", ...presets],
			},
		],
	},
	{
		id: "packages",
		title: "Packages",
		body: "What apps share. Packages never import an app.",
		workspaces: [
			{
				id: "e2e-web",
				name: "e2e-web",
				path: "packages/e2e-web",
				about: "Playwright journeys, the feature map and the performance budgets.",
				uses: ["contracts", "eslint", "typescript"],
			},
			{
				id: "auth",
				name: "auth",
				path: "packages/auth",
				about: "One Better Auth setup for every app that needs a session.",
				uses: ["db", "observability", ...presets],
			},
			{
				id: "db",
				name: "db",
				path: "packages/db",
				about: "The Drizzle schema, migrations and seed data.",
				uses: ["contracts", ...presets],
			},
			{
				id: "observability",
				name: "observability",
				path: "packages/observability",
				about: "Shared crash reporting setup, off until you add a key.",
				uses: [...presets],
			},
			{
				id: "contracts",
				name: "contracts",
				path: "packages/contracts",
				about: "Every route and its Zod schemas. The first file you edit.",
				uses: [...presets],
			},
		],
	},
	{
		id: "tooling",
		title: "Tooling",
		body: "The rules everything runs on, published as presets.",
		workspaces: [
			{
				id: "eslint",
				name: "eslint",
				path: "tooling/eslint",
				about: "Import boundaries, type safety and file structure as lint rules.",
				uses: ["prettier", "typescript"],
			},
			{
				id: "prettier",
				name: "prettier",
				path: "tooling/prettier",
				about: "One formatting preset.",
				uses: ["typescript"],
			},
			{
				id: "typescript",
				name: "typescript",
				path: "tooling/typescript",
				about: "The strict compiler settings every workspace extends.",
				uses: [],
			},
		],
	},
]

/** `script` is the root package.json script behind the command, when there is one. */
export const commands = [
	{
		run: "pnpm dev",
		script: "dev",
		does: "Starts the web app and the API, and rebuilds what you change.",
	},
	{
		run: "pnpm app:prove <feature-id>",
		script: "app:prove",
		does: "Walks a real browser through one feature and keeps the screenshots.",
	},
	{
		run: "docker compose up -d --build",
		does: "Serves the web app and the API from one address behind Nginx.",
	},
] as const satisfies readonly { run: string; script?: string; does: string }[]

/** What `pnpm gen:module notes` writes, by workspace. */
export const generated = [
	{
		workspace: "contracts",
		files: ["notes.schema.ts", "notes.schema.test.ts", "notes.contract.ts"],
	},
	{
		workspace: "backend",
		files: [
			"notes.module.ts",
			"notes.controller.ts",
			"notes.controller.spec.ts",
			"notes.service.ts",
			"notes.service.spec.ts",
		],
	},
	{
		workspace: "web",
		files: ["notes.hooks.ts", "notes.hooks.test.tsx", "notes-view.tsx", "notes-view.test.tsx"],
	},
] as const

/** Display name, and its id in `.ruler/ruler.toml`. */
export const agents = [
	{ name: "Claude Code", id: "claude" },
	{ name: "Codex", id: "codex" },
	{ name: "Cursor", id: "cursor" },
	{ name: "Copilot", id: "copilot" },
	{ name: "Windsurf", id: "windsurf" },
	{ name: "Cline", id: "cline" },
	{ name: "Aider", id: "aider" },
	{ name: "Gemini CLI", id: "gemini-cli" },
	{ name: "Qwen Code", id: "qwen" },
] as const

export type AgentTask = { ask: string; agent: string; skills: readonly string[]; result: string }

export const agentTasks: readonly AgentTask[] = [
	{
		ask: "Add an API endpoint",
		agent: "backend-developer",
		skills: ["orpc-contracts", "nestjs-framework", "drizzle-postgres"],
		result: "It edits the contract first, then the module, then the tests.",
	},
	{
		ask: "Redesign a page",
		agent: "web-frontend-developer",
		skills: ["frontend-design-quality", "impeccable", "frontend-browser-review"],
		result: "It sets a direction, builds the page, then checks it in a real browser.",
	},
	{
		ask: "Build a mobile screen",
		agent: "flutter-expert",
		skills: ["mobile-design-quality", "flutter-ui-architecture", "flutter-device-review"],
		result: "It follows the app's own structure and checks the screen on a device or emulator.",
	},
	{
		ask: "Review a change",
		agent: "code-reviewer",
		skills: ["code-review-and-quality", "security-hardening", "verification-before-completion"],
		result: "It looks for bugs, risks and missing tests, and says what it did not check.",
	},
]

/** `source` is text that must exist in the named file. */
export const checks = [
	{
		title: "Lint",
		body: "Import boundaries, unsafe types and file structure.",
		stage: "Before you push",
		file: ".husky/pre-push",
		source: "turbo run lint typecheck",
	},
	{
		title: "Types",
		body: "Strict TypeScript in every workspace you touched.",
		stage: "Before you push",
		file: ".husky/pre-push",
		source: "typecheck",
	},
	{
		title: "Unit tests",
		body: "Web, API, packages and the lint rules themselves.",
		stage: "Before you push",
		file: ".husky/pre-push",
		source: "turbo run test",
	},
	{
		title: "API tests",
		body: "Every route, against a real PostgreSQL database.",
		stage: "On the pull request",
		file: ".github/workflows/ci.yml",
		source: "name: Backend e2e",
	},
	{
		title: "Browser tests",
		body: "Signed-in and signed-out journeys in Playwright.",
		stage: "On the pull request",
		file: ".github/workflows/ci.yml",
		source: "name: Web e2e auth",
	},
	{
		title: "Budgets",
		body: "Page weight and speed, compared with the stored numbers.",
		stage: "On the pull request",
		file: ".github/workflows/ci.yml",
		source: "name: Performance",
	},
] as const

/** Every line here is in the README's setup instructions. */
export const startSteps = [
	{
		title: "Create your repository",
		body: "Then clone it. You need Node, pnpm and PostgreSQL, and Flutter only for the mobile app.",
		code: "gh repo create <org>/<name> --template Quanby-IT-Solutions/turbo-template --private",
	},
	{
		title: "Install and copy the settings",
		body: "Add a mobile .env the same way if you need the app.",
		code: `pnpm install
cp apps/backend/.env.example apps/backend/.env
cp apps/web/.env.example apps/web/.env
cp packages/db/.env.example packages/db/.env`,
	},
	{
		title: "Fill in three values",
		body: "Put your DATABASE_URL in the backend and db files. SEED_ADMIN_PASSWORD goes in db, and BETTER_AUTH_SECRET in backend. This makes the secret.",
		code: "openssl rand -base64 32",
	},
	{
		title: "Set up the database",
		body: "Creates the tables, then an admin account you can sign in with.",
		code: `pnpm db:push
pnpm db:seed`,
	},
	{
		title: "Run it",
		body: "The web app opens on localhost:3001 and the API on localhost:3000.",
		code: `pnpm build
pnpm dev`,
	},
] as const
