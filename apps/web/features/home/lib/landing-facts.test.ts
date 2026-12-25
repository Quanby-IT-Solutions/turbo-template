import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import {
	agents,
	agentTasks,
	checks,
	commands,
	generated,
	REPO_URL,
	stack,
	startSteps,
	tiers,
} from "./landing-facts"

const root = join(__dirname, "../../../../..")
const read = (path: string) => readFileSync(join(root, path), "utf8")

type Manifest = {
	name: string
	scripts?: Record<string, string>
	dependencies?: Record<string, string>
	devDependencies?: Record<string, string>
}
const manifest = (path: string) => JSON.parse(read(`${path}/package.json`)) as Manifest

describe("landing page facts", () => {
	const workspaces = tiers.flatMap(tier => tier.workspaces)

	it.each(workspaces)("lists what $path really depends on", ({ path, uses }) => {
		const { dependencies, devDependencies } = manifest(path)
		const real = Object.entries({ ...dependencies, ...devDependencies })
			.filter(([, version]) => version.startsWith("workspace:"))
			.map(([name]) => name)
		const claimed = uses.map(id => {
			const target = workspaces.find(workspace => workspace.id === id)
			expect(target, id).toBeDefined()
			return manifest(target!.path).name
		})
		expect(claimed.sort()).toEqual(real.sort())
	})

	it("shows every workspace", () => {
		const real = ["apps", "packages", "tooling"].flatMap(group =>
			readdirSync(join(root, group))
				.map(name => `${group}/${name}`)
				.filter(path => existsSync(join(root, path, "package.json")))
		)
		expect(workspaces.map(workspace => workspace.path).sort()).toEqual(real.sort())
	})

	it("lists the files the generator writes", () => {
		const source = read("turbo/generators/module-plan.ts")
		const names = [...source.matchAll(/file\(`[^`]*\/\$\{n\.kebab\}([^`/]+)`/g)].map(
			match => `notes${match[1]}`
		)
		expect(names.length).toBeGreaterThan(0)
		expect(generated.flatMap(group => [...group.files]).sort()).toEqual(names.sort())
	})

	it("names scripts that exist", () => {
		const scripts = JSON.parse(read("package.json")) as Manifest
		for (const command of commands) {
			if ("script" in command) expect(scripts.scripts).toHaveProperty([command.script])
		}
	})

	it("shows the major versions the workspace installs", () => {
		const catalog = read("pnpm-workspace.yaml")
		for (const item of stack.flat()) {
			if (!("dependency" in item)) continue
			const line = new RegExp(`^\\s+"?${item.dependency}"?: [\\^~]?(\\d+)`, "m").exec(catalog)
			expect(line?.[1], item.name).toBe(item.major)
		}
	})

	it("names the agents that ruler writes for", () => {
		const targets = /default_agents = \[([^\]]*)\]/.exec(read(".ruler/ruler.toml"))?.[1] ?? ""
		const ids = [...targets.matchAll(/"([^"]+)"/g)].map(match => match[1])
		expect(agents.map(agent => agent.id).sort()).toEqual(ids.sort())
	})

	it("names skills and checks that exist", () => {
		for (const skill of agentTasks.flatMap(task => task.skills)) {
			expect(existsSync(join(root, ".ruler/skills", skill, "SKILL.md")), skill).toBe(true)
		}
		for (const { agent } of agentTasks) {
			expect(existsSync(join(root, ".claude/agents", `${agent}.md`)), agent).toBe(true)
		}
		for (const check of checks) expect(read(check.file)).toContain(check.source)
	})

	it("gives setup commands that the README gives", () => {
		const readme = read("README.md")
		for (const line of startSteps.flatMap(step => step.code.split("\n"))) {
			expect(readme).toContain(line)
		}
		expect(readme).toContain(REPO_URL.replace("https://github.com/", ""))
	})
})
