/**
 * Git status helpers. These functions only parse command output; they never
 * modify repository state.
 */

export interface GitStatus {
	branch: string;
	modified: string[];
	untracked: string[];
	staged: string[];
	renamed: string[];
	deleted: string[];
	conflicted: string[];
	isClean: boolean;
}

export interface GitCommit {
	shortHash: string;
	hash: string;
	subject: string;
	author: string;
	date: string;
}

export function parsePorcelainStatus(output: string): GitStatus {
	const status: GitStatus = {
		branch: "",
		modified: [],
		untracked: [],
		staged: [],
		renamed: [],
		deleted: [],
		conflicted: [],
		isClean: true,
	};

	const lines = output.split("\n").filter(Boolean);
	for (const line of lines) {
		if (line.startsWith("# branch.head ")) {
			status.branch = line.slice("# branch.head ".length).trim();
			continue;
		}
		if (line.startsWith("#")) continue;

		status.isClean = false;

		const type = line.charAt(0);
		if (type === "?") {
			status.untracked.push(line.slice(2));
			continue;
		}
		if (type !== "1" && type !== "2" && type !== "u") continue;

		const xy = line.slice(2, 4);
		const x = xy.charAt(0);
		const y = xy.charAt(1);

		// Fields are space-separated. For type 1/u, path is the 10th token (index 9).
		// For type 2, there are two tab-separated paths after the score field.
		let filePath: string;
		const tokens = line.split(" ");
		if (type === "2") {
			// "2 XY ... R<score> OLD\tNEW"
			const tail = tokens.slice(9).join(" ");
			const paths = tail.split("\t");
			filePath = paths[1] ?? paths[0] ?? tail;
		} else {
			filePath = tokens.slice(9).join(" ");
		}

		if (type === "u" || x === "U" || y === "U" || (x === "A" && y === "A") || (x === "D" && y === "D")) {
			status.conflicted.push(filePath);
		} else if (x === "R" || y === "R") {
			status.renamed.push(filePath);
		} else if (x === "A" && y === " ") {
			status.staged.push(filePath);
		} else if (x !== " " && y === " ") {
			status.staged.push(filePath);
		} else if (x === "D" || y === "D") {
			status.deleted.push(filePath);
		} else if (y === "M" || y === "A" || y === "R" || y === "D") {
			status.modified.push(filePath);
		} else if (x === "M") {
			status.staged.push(filePath);
		}
	}

	return status;
}

export function parseLogOutput(output: string): GitCommit[] {
	const commits: GitCommit[] = [];
	const entries = output.split("\u0000").filter(Boolean);
	for (const entry of entries) {
		const [hash, author, date, ...subjectParts] = entry.split("\t");
		if (!hash) continue;
		commits.push({
			shortHash: hash.slice(0, 7),
			hash: hash,
			author: author ?? "",
			date: date ?? "",
			subject: subjectParts.join("\t").trim(),
		});
	}
	return commits;
}

export function formatGitStatusCompact(status: GitStatus): string {
	const parts: string[] = [];
	if (status.branch) parts.push(`branch:${status.branch}`);
	if (status.staged.length) parts.push(`+${status.staged.length}`);
	if (status.modified.length) parts.push(`M${status.modified.length}`);
	if (status.untracked.length) parts.push(`?${status.untracked.length}`);
	if (status.deleted.length) parts.push(`D${status.deleted.length}`);
	if (status.conflicted.length) parts.push(`C${status.conflicted.length}`);
	return parts.length ? parts.join(" ") : "clean";
}
