/**
 * Pure state types and update logic for the Team Buddies dashboard extension.
 *
 * This module contains no Pi-specific imports so it can be unit tested with
 * Node's built-in test runner.
 */

export type AgentStatus =
	| "idle"
	| "running"
	| "waiting"
	| "blocked"
	| "completed"
	| "failed"
	| "aborted";

export interface AgentConfig {
	name: string;
	description: string;
	tools?: string[];
	model?: string;
	thinking?: string;
	filePath: string;
	source: "project" | "user";
}

export interface AgentInstance {
	id: string;
	name: string;
	status: AgentStatus;
	task?: string;
	startTime?: number;
	endTime?: number;
	resultSummary?: string;
	resultFiles?: string[];
	errorMessage?: string;
}

export interface DashboardState {
	projectName: string;
	branch?: string;
	activeModel?: string;
	contextUsage?: { tokens?: number; maxTokens?: number };
	sessionCost?: number;
	agents: AgentConfig[];
	agentInstances: AgentInstance[];
	milestones: Milestone[];
	currentMilestoneIndex: number;
}

export interface Milestone {
	index: number;
	title: string;
	description: string;
	deliverables: string[];
	status: "not-started" | "in-progress" | "completed" | "blocked";
	dependsOn?: number;
}

export function createInitialState(projectName: string): DashboardState {
	return {
		projectName,
		agents: [],
		agentInstances: [],
		milestones: [],
		currentMilestoneIndex: 0,
	};
}

export function updateAgentInstance(
	instances: AgentInstance[],
	update: AgentInstance,
): AgentInstance[] {
	const existingIndex = instances.findIndex((i) => i.id === update.id);
	if (existingIndex === -1) {
		return [...instances, update];
	}
	const next = [...instances];
	next[existingIndex] = update;
	return next;
}

export function removeAgentInstance(
	instances: AgentInstance[],
	id: string,
): AgentInstance[] {
	return instances.filter((i) => i.id !== id);
}

export function resolveAgentModel(
	agent: AgentConfig,
	overrides: Record<string, { model?: string; thinking?: string }>,
): { model?: string; thinking?: string } {
	const override = overrides[agent.name];
	return {
		model: override?.model ?? agent.model,
		thinking: override?.thinking ?? agent.thinking,
	};
}

export function computeAgentCounts(state: DashboardState): {
	active: number;
	completed: number;
	idle: number;
	waiting: number;
	blocked: number;
	failed: number;
} {
	const counts = {
		active: 0,
		completed: 0,
		idle: 0,
		waiting: 0,
		blocked: 0,
		failed: 0,
	};
	for (const instance of state.agentInstances) {
		switch (instance.status) {
			case "running":
				counts.active++;
				break;
			case "completed":
				counts.completed++;
				break;
			case "waiting":
				counts.waiting++;
				break;
			case "blocked":
				counts.blocked++;
				break;
			case "failed":
			case "aborted":
				counts.failed++;
				break;
			default:
				counts.idle++;
				break;
		}
	}
	// Configured agents that have no recent instance count as idle.
	const touched = new Set(state.agentInstances.map((i) => i.name));
	for (const agent of state.agents) {
		if (!touched.has(agent.name)) {
			counts.idle++;
		}
	}
	return counts;
}

export function recomputeMilestoneStatuses(milestones: Milestone[]): Milestone[] {
	const completed = new Set<number>();
	const result: Milestone[] = [];

	for (const m of milestones) {
		const blocked =
			m.dependsOn !== undefined && !completed.has(m.dependsOn);

		let status = m.status;
		if (blocked) {
			status = "blocked";
		} else if (status === "completed") {
			completed.add(m.index);
		}

		result.push({ ...m, status });
	}

	return result;
}

export function findCurrentMilestoneIndex(milestones: Milestone[]): number {
	for (let i = 0; i < milestones.length; i++) {
		if (milestones[i].status !== "completed") {
			return i;
		}
	}
	return milestones.length > 0 ? milestones.length - 1 : 0;
}

export function formatStatusBadge(
	status: AgentStatus | Milestone["status"],
): string {
	switch (status) {
		case "running":
			return "●";
		case "completed":
			return "✓";
		case "failed":
		case "aborted":
			return "✗";
		case "waiting":
			return "◌";
		case "blocked":
			return "⊘";
		case "idle":
		default:
			return "○";
	}
}

export function truncateLines(lines: string[], maxWidth: number): string[] {
	return lines.map((line) => {
		let width = 0;
		let result = "";
		for (const char of line) {
			// Approximate visible width; ANSI escapes are not present in raw data here.
			width += char.charCodeAt(0) > 127 ? 2 : 1;
			if (width > maxWidth) {
				break;
			}
			result += char;
		}
		return result;
	});
}
