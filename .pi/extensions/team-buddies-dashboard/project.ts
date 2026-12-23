/**
 * Project milestone parsing derived from AGENTS.md.
 *
 * Reads the roadmap section and determines progress from existing files.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import type { Milestone } from "./state.ts";

const ROADMAP_HEADER = /#+ Development Roadmap/i;
const MILESTONE_ITEM = /^\s*\d+\.\s*\*\*(.+?)\*\*\s*:?\s*(.*)$/;

export function parseRoadmap(agentsMdContent: string): Array<{
	index: number;
	title: string;
	description: string;
}> {
	const milestones: Array<{ index: number; title: string; description: string }> = [];

	const lines = agentsMdContent.split("\n");
	let inRoadmap = false;
	let index = 1;

	for (const line of lines) {
		if (ROADMAP_HEADER.test(line)) {
			inRoadmap = true;
			continue;
		}
		if (inRoadmap) {
			if (line.match(/^#{1,2}\s/)) {
				break;
			}
			const match = line.match(MILESTONE_ITEM);
			if (match) {
				milestones.push({
					index: index++,
					title: match[1].trim(),
					description: match[2].trim(),
				});
			}
		}
	}

	return milestones;
}

function deliverablesForMilestone(title: string): string[] {
	const lower = title.toLowerCase();
	if (lower.includes("discovery")) {
		return ["research/existing-projects.md", "research/formats.md", "research/open-questions.md"];
	}
	if (lower.includes("architecture") || lower.includes("design")) {
		return ["research/decisions.md", "packages/game-protocol/README.md"];
	}
	if (lower.includes("core gameplay")) {
		return ["packages/game-core/src/index.ts", "packages/game-core/src/physics.ts"];
	}
	if (lower.includes("ai teammates")) {
		return ["packages/game-core/src/ai/teammate.ts"];
	}
	if (lower.includes("ai opponents")) {
		return ["packages/game-core/src/ai/opponent.ts"];
	}
	if (lower.includes("vertical slice")) {
		return [
			"apps/client/src/lobby",
			"apps/server/src/rooms",
			"reports/qa/vertical-slice.md",
		];
	}
	if (lower.includes("broaden")) {
		return ["packages/game-core/src/crates", "packages/game-core/src/weapons"];
	}
	if (lower.includes("polish")) {
		return ["reports/qa/release.md"];
	}
	return [];
}

function fileExists(cwd: string, relativePath: string): boolean {
	try {
		return fs.existsSync(path.join(cwd, relativePath));
	} catch {
		return false;
	}
}

export function buildMilestones(
	cwd: string,
	agentsMdContent: string,
): Milestone[] {
	const parsed = parseRoadmap(agentsMdContent);
	const milestones: Milestone[] = [];

	for (const item of parsed) {
		const deliverables = deliverablesForMilestone(item.title);
		const completedDeliverables = deliverables.filter((d) => fileExists(cwd, d)).length;
		let status: Milestone["status"] = "not-started";
		if (deliverables.length > 0) {
			if (completedDeliverables === deliverables.length) {
				status = "completed";
			} else if (completedDeliverables > 0) {
				status = "in-progress";
			}
		}

		milestones.push({
			index: item.index,
			title: item.title,
			description: item.description,
			deliverables,
			status,
			dependsOn: item.index > 1 ? item.index - 1 : undefined,
		});
	}

	return milestones;
}

export function findRelevantDocs(cwd: string): string[] {
	const candidates = [
		"AGENTS.md",
		"README.md",
		"research/decisions.md",
		"research/open-questions.md",
		"research/existing-projects.md",
		"research/formats.md",
		"packages/game-protocol/README.md",
	];
	return candidates.filter((c) => fileExists(cwd, c));
}
