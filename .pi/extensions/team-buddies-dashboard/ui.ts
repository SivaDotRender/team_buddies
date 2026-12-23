/**
 * Shared TUI rendering helpers and reusable list component.
 */

import { matchesKey, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import type { Theme } from "@earendil-works/pi-coding-agent";
import type { AgentConfig, AgentInstance, Milestone } from "./state.ts";
import { formatStatusBadge, resolveAgentModel } from "./state.ts";
import type { GitStatus, GitCommit } from "./git.ts";

export interface ListScreenProps<T> {
	items: T[];
	selectedIndex: number;
	theme: Theme;
	title: string;
	subtitle?: string;
	renderItem: (item: T, index: number, width: number) => string[];
	footer?: string;
}

export class ListScreen<T> {
	private props: ListScreenProps<T>;
	private cachedWidth?: number;
	private cachedLines?: string[];

	constructor(props: ListScreenProps<T>) {
		this.props = props;
	}

	moveSelection(delta: number): void {
		const len = this.props.items.length;
		if (len === 0) return;
		this.props.selectedIndex = (this.props.selectedIndex + delta + len) % len;
		this.invalidate();
	}

	getSelectedIndex(): number {
		return this.props.selectedIndex;
	}

	getSelectedItem(): T | undefined {
		return this.props.items[this.props.selectedIndex];
	}

	invalidate(): void {
		this.cachedWidth = undefined;
		this.cachedLines = undefined;
	}

	handleInput(data: string, onClose: () => void, onSelect?: (item: T) => void): boolean {
		if (matchesKey(data, "escape") || matchesKey(data, "ctrl+c")) {
			onClose();
			return true;
		}
		if (matchesKey(data, "up")) {
			this.moveSelection(-1);
			return true;
		}
		if (matchesKey(data, "down")) {
			this.moveSelection(1);
			return true;
		}
		if (matchesKey(data, "enter")) {
			const selected = this.getSelectedItem();
			if (selected && onSelect) onSelect(selected);
			return true;
		}
		return false;
	}

	render(width: number): string[] {
		if (this.cachedLines && this.cachedWidth === width) {
			return this.cachedLines;
		}

		const { theme, title, subtitle, items, renderItem, footer } = this.props;
		const lines: string[] = [];

		lines.push(truncateToWidth(theme.fg("accent", ` ${title} `), width));
		if (subtitle) {
			lines.push(truncateToWidth(theme.fg("dim", ` ${subtitle}`), width));
		}
		lines.push(truncateToWidth(theme.fg("borderMuted", "─".repeat(width)), width));

		if (items.length === 0) {
			lines.push(truncateToWidth(theme.fg("dim", "  Nothing to show."), width));
		} else {
			for (let i = 0; i < items.length; i++) {
				const prefix = i === this.props.selectedIndex ? theme.fg("accent", "> ") : "  ";
				const itemLines = renderItem(items[i], i, width - 2);
				for (let j = 0; j < itemLines.length; j++) {
					lines.push(truncateToWidth(prefix + itemLines[j], width));
				}
			}
		}

		if (footer) {
			lines.push(truncateToWidth(theme.fg("borderMuted", "─".repeat(width)), width));
			lines.push(truncateToWidth(theme.fg("dim", ` ${footer}`), width));
		}

		this.cachedWidth = width;
		this.cachedLines = lines;
		return lines;
	}
}

export function renderAgentRow(
	agent: AgentConfig,
	instance: AgentInstance | undefined,
	overrides: Record<string, { model?: string; thinking?: string }>,
	theme: Theme,
	width: number,
): string[] {
	const resolved = resolveAgentModel(agent, overrides);
	const status = instance?.status ?? "idle";
	const badge = theme.fg(statusColor(status), formatStatusBadge(status));
	const model = resolved.model ? theme.fg("dim", `(${resolved.model})`) : "";
	const task = instance?.task ? ` — ${instance.task}` : "";
	const primary = `${badge} ${theme.fg("text", agent.name)} ${model}${theme.fg("muted", task)}`;
	const lines = [truncateToWidth(primary, width)];
	if (width > 40) {
		lines.push(truncateToWidth(theme.fg("dim", `    ${agent.description}`), width));
	}
	return lines;
}

export function renderMilestoneRow(milestone: Milestone, theme: Theme, width: number): string[] {
	const badge = theme.fg(statusColor(milestone.status), formatStatusBadge(milestone.status));
	const primary = `${badge} ${milestone.index}. ${theme.fg("text", milestone.title)}`;
	const lines = [truncateToWidth(primary, width)];
	if (milestone.description && width > 40) {
		lines.push(truncateToWidth(theme.fg("dim", `    ${milestone.description}`), width));
	}
	if (milestone.deliverables.length > 0 && width > 40) {
		const files = milestone.deliverables.join(", ");
		lines.push(truncateToWidth(theme.fg("muted", `    → ${files}`), width));
	}
	return lines;
}

export function renderGitStatus(status: GitStatus, theme: Theme, width: number): string[] {
	const lines: string[] = [];
	lines.push(truncateToWidth(`${theme.fg("accent", "Branch: ")}${status.branch || "unknown"}`, width));
	if (status.isClean) {
		lines.push(truncateToWidth(theme.fg("success", "Working tree clean"), width));
		return lines;
	}
	const sections: Array<[string, string[]]> = [
		["Staged", status.staged],
		["Modified", status.modified],
		["Untracked", status.untracked],
		["Deleted", status.deleted],
		["Renamed", status.renamed],
		["Conflicted", status.conflicted],
	];
	for (const [label, files] of sections) {
		if (files.length === 0) continue;
		lines.push(truncateToWidth(theme.fg("accent", `${label} (${files.length}):`), width));
		for (const file of files) {
			lines.push(truncateToWidth(theme.fg("text", `  ${file}`), width));
		}
	}
	return lines;
}

export function renderGitLog(commits: GitCommit[], theme: Theme, width: number): string[] {
	const lines: string[] = [];
	lines.push(truncateToWidth(theme.fg("accent", "Recent commits:"), width));
	for (const commit of commits.slice(0, 10)) {
		const line = `${theme.fg("dim", commit.shortHash)} ${theme.fg("text", commit.subject)} ${theme.fg("muted", `(${commit.author})`)}`;
		lines.push(truncateToWidth(line, width));
	}
	return lines;
}

export function renderStatusWidget(
	state: {
		projectName: string;
		branch?: string;
		activeModel?: string;
		contextUsage?: { tokens?: number; maxTokens?: number };
		sessionCost?: number;
		milestones: Milestone[];
		currentMilestoneIndex: number;
		agentCounts: { active: number; completed: number; idle: number };
	},
	theme: Theme,
	width: number,
): string[] {
	const current = state.milestones[state.currentMilestoneIndex];

	const leftParts: string[] = [theme.fg("accent", state.projectName)];
	if (state.branch) leftParts.push(theme.fg("dim", `(${state.branch})`));
	const left = leftParts.join(" ");

	const rightParts: string[] = [];
	if (state.activeModel) rightParts.push(theme.fg("text", state.activeModel));
	if (current) rightParts.push(theme.fg("muted", `M${current.index}: ${current.title}`));
	const right = rightParts.join(" | ");

	const leftWidth = visibleWidth(left);
	const rightWidth = visibleWidth(right);
	let middle = "";
	if (leftWidth + rightWidth < width - 2) {
		middle = " ".repeat(width - leftWidth - rightWidth);
	}
	const line1 = truncateToWidth(left + middle + right, width);

	const counts = state.agentCounts;
	const countParts: string[] = [];
	if (counts.active > 0) countParts.push(theme.fg("accent", `${counts.active} running`));
	if (counts.completed > 0) countParts.push(theme.fg("success", `${counts.completed} done`));
	if (counts.idle > 0) countParts.push(theme.fg("muted", `${counts.idle} idle`));

	const usageParts: string[] = [];
	if (state.contextUsage?.tokens != null) {
		const pct =
			state.contextUsage.maxTokens && state.contextUsage.maxTokens > 0
				? Math.round((state.contextUsage.tokens / state.contextUsage.maxTokens) * 100)
				: undefined;
		const ctxText = pct != null ? `${pct}% ctx` : `${state.contextUsage.tokens} ctx`;
		usageParts.push(theme.fg("muted", ctxText));
	}
	if (state.sessionCost != null && state.sessionCost > 0) {
		usageParts.push(theme.fg("muted", `$${state.sessionCost.toFixed(3)}`));
	}

	const line2Parts = [...countParts, ...usageParts];
	const line2 = truncateToWidth(line2Parts.join(" | "), width);

	return line2 ? [line1, line2] : [line1];
}

function statusColor(
	status: AgentInstance["status"] | Milestone["status"],
): keyof Theme["colors"] {
	switch (status) {
		case "running":
			return "accent";
		case "completed":
			return "success";
		case "failed":
		case "aborted":
			return "error";
		case "waiting":
			return "warning";
		case "blocked":
			return "error";
		case "idle":
		case "not-started":
		case "in-progress":
		default:
			return "muted";
	}
}
