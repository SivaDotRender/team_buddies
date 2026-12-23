/**
 * Unit tests for pure state, project, and git helpers.
 *
 * Run with: node --test .pi/extensions/team-buddies-dashboard/test/state.test.ts
 */

import { describe, it } from "node:test";
import assert from "node:assert";
import {
	computeAgentCounts,
	createInitialState,
	findCurrentMilestoneIndex,
	recomputeMilestoneStatuses,
	updateAgentInstance,
} from "../state.ts";
import { parseRoadmap, buildMilestones } from "../project.ts";
import { parsePorcelainStatus, parseLogOutput, formatGitStatusCompact } from "../git.ts";

describe("state", () => {
	it("createInitialState builds empty state", () => {
		const state = createInitialState("Team Buddies");
		assert.strictEqual(state.projectName, "Team Buddies");
		assert.deepStrictEqual(state.agents, []);
		assert.deepStrictEqual(state.agentInstances, []);
	});

	it("updateAgentInstance appends new instance", () => {
		const instances = updateAgentInstance([], { id: "a-1", name: "a", status: "running" });
		assert.strictEqual(instances.length, 1);
		assert.strictEqual(instances[0].status, "running");
	});

	it("updateAgentInstance replaces existing by id", () => {
		let instances = updateAgentInstance([], { id: "a-1", name: "a", status: "running" });
		instances = updateAgentInstance(instances, { id: "a-1", name: "a", status: "completed" });
		assert.strictEqual(instances.length, 1);
		assert.strictEqual(instances[0].status, "completed");
	});

	it("computeAgentCounts counts configured and instance states", () => {
		const state = createInitialState("Team Buddies");
		state.agents = [
			{ name: "scout", description: "x", filePath: "/a.md", source: "project" },
			{ name: "worker", description: "x", filePath: "/b.md", source: "project" },
		];
		state.agentInstances = [
			{ id: "scout-1", name: "scout", status: "running" },
			{ id: "worker-1", name: "worker", status: "completed" },
		];
		const counts = computeAgentCounts(state);
		assert.strictEqual(counts.active, 1);
		assert.strictEqual(counts.completed, 1);
		assert.strictEqual(counts.idle, 0);
	});

	it("idle agents without instances count as idle", () => {
		const state = createInitialState("Team Buddies");
		state.agents = [{ name: "scout", description: "x", filePath: "/a.md", source: "project" }];
		const counts = computeAgentCounts(state);
		assert.strictEqual(counts.idle, 1);
	});
});

describe("milestones", () => {
	it("recomputeMilestoneStatuses marks dependent milestones blocked", () => {
		const milestones = recomputeMilestoneStatuses([
			{ index: 1, title: "A", description: "", deliverables: [], status: "not-started", dependsOn: undefined },
			{ index: 2, title: "B", description: "", deliverables: [], status: "in-progress", dependsOn: 1 },
		]);
		assert.strictEqual(milestones[0].status, "not-started");
		assert.strictEqual(milestones[1].status, "blocked");
	});

	it("recomputeMilestoneStatuses propagates completion", () => {
		const milestones = recomputeMilestoneStatuses([
			{ index: 1, title: "A", description: "", deliverables: [], status: "completed" },
			{ index: 2, title: "B", description: "", deliverables: [], status: "in-progress", dependsOn: 1 },
		]);
		assert.strictEqual(milestones[1].status, "in-progress");
	});

	it("findCurrentMilestoneIndex returns first non-completed", () => {
		const index = findCurrentMilestoneIndex([
			{ index: 1, title: "A", description: "", deliverables: [], status: "completed" },
			{ index: 2, title: "B", description: "", deliverables: [], status: "in-progress" },
			{ index: 3, title: "C", description: "", deliverables: [], status: "not-started" },
		]);
		assert.strictEqual(index, 1);
	});
});

describe("project parsing", () => {
	it("parseRoadmap extracts milestone titles", () => {
		const md = `
# Development Roadmap

1. **Discovery**: define the game
2. **Design**: design the architecture
3. **Build**: implement it

# Something else
`;
		const parsed = parseRoadmap(md);
		assert.strictEqual(parsed.length, 3);
		assert.strictEqual(parsed[0].title, "Discovery");
		assert.strictEqual(parsed[0].description, "define the game");
	});

	it("parseRoadmap returns empty when no roadmap section", () => {
		assert.strictEqual(parseRoadmap("# Hello\n\nNothing here.").length, 0);
	});
});

describe("git parsing", () => {
	it("parsePorcelainStatus reads branch and files", () => {
		const output = `# branch.head main\n# branch.upstream origin/main\n1 .M N... 100644 100644 100644 e69de29 e69de29 e69de29 src/index.ts\n1 M. N... 100644 100644 100644 e69de29 e69de29 e69de29 staged.ts\n? src/new.ts\n1 .D N... 100644 100644 0000000 e69de29 e69de29 0000000 old.ts\n2 R. N... 100644 100644 100644 e69de29 e69de29 e69de29 R100 old.ts\tnew-name.ts\nu UU N... 100644 100644 100644 e69de29 e69de29 e69de29 conflict.ts\n`;
		const status = parsePorcelainStatus(output);
		assert.strictEqual(status.branch, "main");
		assert.strictEqual(status.modified.length, 1);
		assert.strictEqual(status.modified[0], "src/index.ts");
		assert.strictEqual(status.staged.length, 1);
		assert.strictEqual(status.staged[0], "staged.ts");
		assert.strictEqual(status.untracked.length, 1);
		assert.strictEqual(status.untracked[0], "src/new.ts");
		assert.strictEqual(status.deleted.length, 1);
		assert.strictEqual(status.renamed.length, 1);
		assert.strictEqual(status.conflicted.length, 1);
		assert.strictEqual(status.isClean, false);
	});

	it("parsePorcelainStatus reports clean tree", () => {
		const status = parsePorcelainStatus("# branch.head main\n");
		assert.strictEqual(status.isClean, true);
	});

	it("parseLogOutput splits null-delimited entries", () => {
		const output = "abc1234\tAlice\t2 days ago\tInitial commit\0def5678\tBob\t1 day ago\tAdd feature\0";
		const commits = parseLogOutput(output);
		assert.strictEqual(commits.length, 2);
		assert.strictEqual(commits[0].shortHash, "abc1234");
		assert.strictEqual(commits[0].subject, "Initial commit");
		assert.strictEqual(commits[1].author, "Bob");
	});

	it("formatGitStatusCompact summarizes dirty tree", () => {
		const status = parsePorcelainStatus(
			"# branch.head feat-x\n1 .M N... 100644 100644 100644 e69de29 e69de29 e69de29 a.ts\n? b.ts\n",
		);
		const compact = formatGitStatusCompact(status);
		assert.match(compact, /branch:feat-x/);
		assert.match(compact, /M1/);
		assert.match(compact, /\?1/);
	});
});
