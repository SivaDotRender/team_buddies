/**
 * Team Buddies project dashboard extension for Pi.
 *
 * Adds:
 * - /agents   : view configured agents, their status, and recent results
 * - /project  : view roadmap milestones derived from AGENTS.md
 * - /git      : view git status and recent commits (read-only)
 * - A compact persistent status widget above the editor
 *
 * All heavy lifting is delegated to helper modules so Pi can still start if
 * this extension fails to initialize.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import type { AssistantMessage, ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { CONFIG_DIR_NAME } from "@earendil-works/pi-coding-agent";
import { discoverAgents, mergeAgentOverrides, type AgentOverride } from "./agents.ts";
import { buildMilestones, findRelevantDocs, parseRoadmap } from "./project.ts";
import { formatGitStatusCompact, parseLogOutput, parsePorcelainStatus } from "./git.ts";
import {
	computeAgentCounts,
	createInitialState,
	findCurrentMilestoneIndex,
	recomputeMilestoneStatuses,
	updateAgentInstance,
	type AgentInstance,
	type DashboardState,
} from "./state.ts";
import { matchesKey } from "@earendil-works/pi-tui";
import {
	ListScreen,
	renderAgentRow,
	renderGitLog,
	renderGitStatus,
	renderMilestoneRow,
	renderStatusWidget,
} from "./ui.ts";

const EXTENSION_NAME = "team-buddies-dashboard";

function resolveProjectName(cwd: string): string {
	try {
		const pkg = JSON.parse(fs.readFileSync(path.join(cwd, "package.json"), "utf-8")) as {
			name?: string;
		};
		if (pkg.name) return pkg.name;
	} catch {
		// fall through
	}
	return path.basename(cwd);
}

function getSettingsSubagentOverrides(pi: ExtensionAPI): Record<string, AgentOverride> {
	try {
		const settings = pi.getSettings();
		const subagents = settings.subagents as Record<string, Record<string, AgentOverride>> | undefined;
		return subagents?.agentOverrides ?? {};
	} catch {
		return {};
	}
}

function readProjectAgentsMd(cwd: string): string | undefined {
	try {
		return fs.readFileSync(path.join(cwd, "AGENTS.md"), "utf-8");
	} catch {
		return undefined;
	}
}

function loadState(pi: ExtensionAPI, ctx: ExtensionContext): DashboardState {
	const cwd = ctx.cwd;
	const overrides = getSettingsSubagentOverrides(pi);
	const discovered = discoverAgents(cwd, true);
	const allAgents = mergeAgentOverrides([...discovered.user, ...discovered.project], overrides);

	const agentsMd = readProjectAgentsMd(cwd);
	const milestones = agentsMd
		? recomputeMilestoneStatuses(buildMilestones(cwd, agentsMd))
		: [];

	const state = createInitialState(resolveProjectName(cwd));
	state.agents = allAgents;
	state.milestones = milestones;
	state.currentMilestoneIndex = findCurrentMilestoneIndex(milestones);
	return state;
}

function updateModelAndUsage(state: DashboardState, ctx: ExtensionContext): void {
	state.activeModel = ctx.model ? `${ctx.model.provider}/${ctx.model.id}` : undefined;
	const usage = ctx.getContextUsage();
	state.contextUsage = usage
		? { tokens: usage.tokens, maxTokens: usage.maxTokens }
		: undefined;

	let cost = 0;
	for (const entry of ctx.sessionManager.getBranch()) {
		if (entry.type === "message" && entry.message.role === "assistant") {
			const m = entry.message as AssistantMessage;
			cost += m.usage.cost.total ?? 0;
		}
	}
	state.sessionCost = cost;
}

async function updateGitBranch(state: DashboardState, ctx: ExtensionContext): Promise<void> {
	try {
		const result = await pi.exec("git", ["branch", "--show-current"], {
			cwd: ctx.cwd,
			timeout: 3000,
		});
		state.branch = result.stdout.trim() || undefined;
	} catch {
		state.branch = undefined;
	}
}

function refreshStatusWidget(state: DashboardState, ctx: ExtensionContext): void {
	if (!ctx.hasUI) return;
	const counts = computeAgentCounts(state);
	ctx.ui.setWidget(
		EXTENSION_NAME,
		(tui, theme) => ({
			render: (width: number) =>
				renderStatusWidget(
					{
						projectName: state.projectName,
						branch: state.branch,
						activeModel: state.activeModel,
						contextUsage: state.contextUsage,
						sessionCost: state.sessionCost,
						milestones: state.milestones,
						currentMilestoneIndex: state.currentMilestoneIndex,
						agentCounts: {
							active: counts.active,
							completed: counts.completed,
							idle: counts.idle,
						},
					},
					theme,
					width,
				),
			invalidate: () => {},
		}),
		{ placement: "aboveEditor" },
	);
}

interface RunningToolInfo {
	agentName: string;
	task?: string;
}

function identifyAgentFromTool(
	state: DashboardState,
	toolName: string,
	args: Record<string, unknown>,
): { agentName: string; task?: string } | undefined {
	let agentName: string | undefined;

	// Direct agent tool name match (e.g. a registered tool per agent).
	if (state.agents.some((a) => a.name === toolName)) {
		agentName = toolName;
	}

	// Generic subagent tool: try to read the agent name from arguments.
	if (!agentName && toolName === "subagent") {
		const agentArg = args.agent;
		if (typeof agentArg === "string") {
			agentName = agentArg;
		} else {
			const tasks = args.tasks;
			if (Array.isArray(tasks) && tasks.length > 0 && typeof tasks[0].agent === "string") {
				agentName = tasks[0].agent;
			}
		}
	}

	if (!agentName) return undefined;

	const taskText =
		toolName === "subagent" ? String(args.task ?? "") : "";
	return { agentName, task: taskText.slice(0, 120) || undefined };
}

function extractResultFiles(text: string): string[] {
	const files: string[] = [];
	const regex = /(?:saved to|written to|path:|file:|→)\s+([\w./~][\w./~\-]*)/gi;
	let match: RegExpExecArray | null;
	while ((match = regex.exec(text)) !== null) {
		files.push(match[1]);
	}
	return [...new Set(files)].slice(0, 8);
}

export default function teamBuddiesDashboardExtension(pi: ExtensionAPI): void {
	let state: DashboardState | undefined;
	const runningToolCalls = new Map<string, RunningToolInfo>();

	function ensureState(ctx: ExtensionContext): DashboardState {
		if (!state) {
			state = loadState(pi, ctx);
		}
		return state;
	}

	pi.on("session_start", async (_event, ctx) => {
		try {
			ensureState(ctx);
			updateModelAndUsage(state!, ctx);
			await updateGitBranch(state!, ctx);
			refreshStatusWidget(state!, ctx);
		} catch (err) {
			console.error(`[${EXTENSION_NAME}] session_start error:`, err);
		}
	});

	pi.on("model_select", async (_event, ctx) => {
		if (!state) return;
		try {
			updateModelAndUsage(state, ctx);
			refreshStatusWidget(state, ctx);
		} catch (err) {
			console.error(`[${EXTENSION_NAME}] model_select error:`, err);
		}
	});

	pi.on("turn_end", async (_event, ctx) => {
		if (!state) return;
		try {
			updateModelAndUsage(state, ctx);
			await updateGitBranch(state, ctx);
			refreshStatusWidget(state, ctx);
		} catch (err) {
			console.error(`[${EXTENSION_NAME}] turn_end error:`, err);
		}
	});

	pi.on("tool_execution_start", async (event, ctx) => {
		if (!state) return;
		try {
			const info = identifyAgentFromTool(state, event.toolName, event.args as Record<string, unknown>);
			if (!info) return;

			const id = `${info.agentName}-${event.toolCallId}`;
			runningToolCalls.set(event.toolCallId, info);

			state.agentInstances = updateAgentInstance(state.agentInstances, {
				id,
				name: info.agentName,
				status: "running",
				task: info.task,
				startTime: Date.now(),
			});
			refreshStatusWidget(state, ctx);
		} catch (err) {
			console.error(`[${EXTENSION_NAME}] tool_execution_start error:`, err);
		}
	});

	pi.on("tool_execution_end", async (event, ctx) => {
		if (!state) return;
		try {
			const info = runningToolCalls.get(event.toolCallId);
			runningToolCalls.delete(event.toolCallId);
			if (!info) return;

			const id = `${info.agentName}-${event.toolCallId}`;
			const existing = state.agentInstances.find((i) => i.id === id);
			const resultText = event.result?.content
				?.map((c) => (c.type === "text" ? c.text : ""))
				.join(" ") ?? "";

			state.agentInstances = updateAgentInstance(state.agentInstances, {
				id,
				name: info.agentName,
				status: event.isError ? "failed" : "completed",
				task: existing?.task ?? info.task,
				startTime: existing?.startTime,
				endTime: Date.now(),
				resultSummary: resultText.slice(0, 200),
				resultFiles: extractResultFiles(resultText),
				errorMessage: event.isError ? event.result?.content?.[0]?.text : undefined,
			});
			refreshStatusWidget(state, ctx);
		} catch (err) {
			console.error(`[${EXTENSION_NAME}] tool_execution_end error:`, err);
		}
	});

	// ---------- /agents command ----------
	pi.registerCommand("agents", {
		description: "Show Team Buddies agent dashboard",
		handler: async (_args, ctx) => {
			if (ctx.mode !== "tui") {
				ctx.ui.notify("/agents requires interactive mode", "error");
				return;
			}
			const s = ensureState(ctx);
			const overrides = getSettingsSubagentOverrides(pi);
			const instanceByName = new Map<string, AgentInstance>();
			for (const instance of s.agentInstances) {
				// Keep the most recent instance per agent name.
				instanceByName.set(instance.name, instance);
			}

			await ctx.ui.custom<void>((tui, theme, keybindings, done) => {
				const items = s.agents;
				const screen = new ListScreen<AgentConfig>({
					items,
					selectedIndex: 0,
					theme,
					title: "Team Buddies Agents",
					subtitle: `${s.agents.length} configured`,
					renderItem: (agent) =>
						renderAgentRow(agent, instanceByName.get(agent.name), overrides, theme, tui.width),
					footer: "↑↓ navigate · enter inspect · esc close · a abort run",
				});

				return {
					render: (width: number) => screen.render(width),
					invalidate: () => screen.invalidate(),
					handleInput: (data: string) => {
						if (matchesKey(data, "a")) {
							const running = s.agentInstances.filter((i) => i.status === "running");
							if (running.length > 0) {
								ctx.abort();
								ctx.ui.notify(`Abort requested for ${running.length} running agent(s)`, "warning");
							} else {
								ctx.ui.notify("No running agents to abort", "info");
							}
							return;
						}

						screen.handleInput(
							data,
							() => done(),
							(agent) => {
								const inst = instanceByName.get(agent.name);
								const details = inst
									? `${inst.status}\nTask: ${inst.task ?? "—"}\nResult: ${inst.resultSummary ?? "—"}\nFiles: ${inst.resultFiles?.join(", ") ?? "—"}`
									: "No recent run recorded.";
								ctx.ui.notify(`${agent.name}\n${details}`, "info");
							},
						);
					},
				};
			});
		},
	});

	// ---------- /project command ----------
	pi.registerCommand("project", {
		description: "Show Team Buddies project roadmap",
		handler: async (_args, ctx) => {
			if (ctx.mode !== "tui") {
				ctx.ui.notify("/project requires interactive mode", "error");
				return;
			}
			const s = ensureState(ctx);

			await ctx.ui.custom<void>((tui, theme, keybindings, done) => {
				const screen = new ListScreen<Milestone>({
					items: s.milestones,
					selectedIndex: s.currentMilestoneIndex,
					theme,
					title: "Team Buddies Roadmap",
					subtitle: `Current: ${s.milestones[s.currentMilestoneIndex]?.title ?? "unknown"}`,
					renderItem: (milestone) => renderMilestoneRow(milestone, theme, tui.width),
					footer: "↑↓ navigate · d docs · esc close",
				});

				return {
					render: (width: number) => screen.render(width),
					invalidate: () => screen.invalidate(),
					handleInput: (data: string) => {
						if (matchesKey(data, "d")) {
							const docs = findRelevantDocs(ctx.cwd);
							ctx.ui.notify(`Docs:\n${docs.join("\n") || "None found"}`, "info");
							return;
						}
						screen.handleInput(data, () => done());
					},
				};
			});
		},
	});

	// ---------- /git command ----------
	pi.registerCommand("git", {
		description: "Show Team Buddies git status (read-only)",
		handler: async (_args, ctx) => {
			if (ctx.mode !== "tui") {
				ctx.ui.notify("/git requires interactive mode", "error");
				return;
			}
			const s = ensureState(ctx);

			let status = parsePorcelainStatus("# branch.head unknown\n");
			let commits: ReturnType<typeof parseLogOutput> = [];
			try {
				const statusResult = await pi.exec("git", ["status", "--porcelain=2", "-b"], {
					cwd: ctx.cwd,
					timeout: 5000,
				});
				status = parsePorcelainStatus(statusResult.stdout);
			} catch {
				// Leave defaults.
			}
			try {
				const logResult = await pi.exec(
					"git",
					["log", "-n", "15", "--pretty=format:%H\t%an\t%ar\t%s\x00"],
					{ cwd: ctx.cwd, timeout: 5000 },
				);
				commits = parseLogOutput(logResult.stdout);
			} catch {
				// Leave defaults.
			}

			const agentPaths = new Set([
				".pi/agents/",
				"research/",
				...s.agents.map((a) => a.name),
			]);
			const allChanged = [
				...status.staged,
				...status.modified,
				...status.untracked,
				...status.deleted,
				...status.renamed,
			];
			const agentRelatedFiles = allChanged.filter((file) =>
				agentPaths.some((marker) => file.includes(marker)),
			);

			await ctx.ui.custom<void>((tui, theme, _kb, done) => {
				let cachedWidth: number | undefined;
				let cachedLines: string[] | undefined;

				const invalidate = () => {
					cachedWidth = undefined;
					cachedLines = undefined;
				};

				return {
					render: (width: number) => {
						if (cachedLines && cachedWidth === width) return cachedLines;

						const lines: string[] = [];
						lines.push(
							theme.fg("accent", " Git Status ") +
								theme.fg("dim", ` (${status.branch || "unknown"})`),
						);
						lines.push(theme.fg("borderMuted", "─".repeat(width)));
						lines.push(...renderGitStatus(status, theme, width));

						if (agentRelatedFiles.length > 0) {
							lines.push("");
							lines.push(
								truncateToWidth(
									theme.fg("accent", `Agent-related changes (${agentRelatedFiles.length}):`),
									width,
								),
							);
							for (const file of agentRelatedFiles) {
								lines.push(truncateToWidth(theme.fg("text", `  ${file}`), width));
							}
						}

						lines.push("");
						lines.push(...renderGitLog(commits, theme, width));
						lines.push("");
						lines.push(theme.fg("dim", " Press Escape to close "));

						cachedWidth = width;
						cachedLines = lines.map((l) => truncateToWidth(l, width));
						return cachedLines;
					},
					invalidate,
					handleInput: (data: string) => {
						if (matchesKey(data, "escape") || matchesKey(data, "ctrl+c")) {
							done();
						}
					},
				};
			});
		},
	});

	// ---------- Compact status footer segment ----------
	pi.on("agent_settled", async (_event, ctx) => {
		if (!state) return;
		try {
			const counts = computeAgentCounts(state);
			const parts: string[] = [];
			if (counts.active) parts.push(ctx.ui.theme.fg("accent", `${counts.active} running`));
			if (counts.waiting) parts.push(ctx.ui.theme.fg("warning", `${counts.waiting} waiting`));
			if (counts.blocked) parts.push(ctx.ui.theme.fg("error", `${counts.blocked} blocked`));
			if (parts.length) {
				ctx.ui.setStatus(EXTENSION_NAME, `Agents: ${parts.join(" ")}`);
			} else {
				ctx.ui.setStatus(EXTENSION_NAME, undefined);
			}
			refreshStatusWidget(state, ctx);
		} catch (err) {
			console.error(`[${EXTENSION_NAME}] agent_settled error:`, err);
		}
	});

	// Clean up widget on shutdown.
	pi.on("session_shutdown", async (_event, ctx) => {
		try {
			ctx.ui.setWidget(EXTENSION_NAME, undefined);
			ctx.ui.setStatus(EXTENSION_NAME, undefined);
		} catch {
			// Ignore cleanup errors.
		}
	});
}
