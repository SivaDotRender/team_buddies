/**
 * Agent discovery and configuration merging.
 *
 * Reuses Pi's exported `parseFrontmatter` to read agent markdown files in the
 * same format used by the subagent example.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { parseFrontmatter, CONFIG_DIR_NAME, getAgentDir } from "@earendil-works/pi-coding-agent";
import type { AgentConfig } from "./state.ts";

export interface AgentOverride {
	model?: string;
	thinking?: string;
}

interface RawFrontmatter {
	name?: unknown;
	description?: unknown;
	tools?: unknown;
	model?: unknown;
	thinking?: unknown;
}

function parseToolList(value: unknown): string[] | undefined {
	const raw = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : [];
	const tools = raw
		.filter((t): t is string => typeof t === "string")
		.map((t) => t.trim())
		.filter(Boolean);
	return tools.length > 0 ? tools : undefined;
}

function isDirectory(p: string): boolean {
	try {
		return fs.statSync(p).isDirectory();
	} catch {
		return false;
	}
}

function loadAgentsFromDir(dir: string, source: "project" | "user"): AgentConfig[] {
	const agents: AgentConfig[] = [];
	if (!isDirectory(dir)) return agents;

	let entries: fs.Dirent[];
	try {
		entries = fs.readdirSync(dir, { withFileTypes: true });
	} catch {
		return agents;
	}

	for (const entry of entries) {
		if (!entry.name.endsWith(".md")) continue;
		if (!entry.isFile() && !entry.isSymbolicLink()) continue;

		const filePath = path.join(dir, entry.name);
		let content: string;
		try {
			content = fs.readFileSync(filePath, "utf-8");
		} catch {
			continue;
		}

		const { frontmatter } = parseFrontmatter<RawFrontmatter>(content);
		if (typeof frontmatter.name !== "string" || typeof frontmatter.description !== "string") {
			continue;
		}

		agents.push({
			name: frontmatter.name,
			description: frontmatter.description,
			tools: parseToolList(frontmatter.tools),
			model: typeof frontmatter.model === "string" ? frontmatter.model : undefined,
			thinking: typeof frontmatter.thinking === "string" ? frontmatter.thinking : undefined,
			filePath,
			source,
		});
	}

	return agents;
}

export function findProjectAgentsDir(cwd: string): string | null {
	let currentDir = cwd;
	while (true) {
		const candidate = path.join(currentDir, CONFIG_DIR_NAME, "agents");
		if (isDirectory(candidate)) return candidate;
		const parentDir = path.dirname(currentDir);
		if (parentDir === currentDir) return null;
		currentDir = parentDir;
	}
}

export function discoverAgents(
	cwd: string,
	includeUser = true,
): { project: AgentConfig[]; user: AgentConfig[] } {
	const projectDir = findProjectAgentsDir(cwd);
	const projectAgents = projectDir ? loadAgentsFromDir(projectDir, "project") : [];
	const userAgents = includeUser ? loadAgentsFromDir(path.join(getAgentDir(), "agents"), "user") : [];
	return { project: projectAgents, user: userAgents };
}

export function mergeAgentOverrides(
	agents: AgentConfig[],
	overrides: Record<string, AgentOverride>,
): AgentConfig[] {
	return agents.map((agent) => {
		const override = overrides[agent.name];
		if (!override) return agent;
		return {
			...agent,
			model: override.model ?? agent.model,
			thinking: override.thinking ?? agent.thinking,
		};
	});
}
