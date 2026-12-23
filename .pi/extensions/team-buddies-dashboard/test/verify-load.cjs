/**
 * Smoke test: load the extension entry point with a fake ExtensionAPI and
 * verify it registers the expected commands without throwing.
 */

const PI_ROOT =
	process.env.PI_AGENT_ROOT ??
	"/Users/sivathmicansivakumaran/.pi/agent/install/releases/1.11.0/node_modules";

const jiti = require("jiti")(__filename, {
	alias: {
		"@earendil-works/pi-coding-agent": `${PI_ROOT}/@earendil-works/pi-coding-agent/dist/index.js`,
		"@earendil-works/pi-tui": `${PI_ROOT}/@earendil-works/pi-tui/dist/index.js`,
	},
});

async function main() {
	const commands = [];
	const handlers = {};

	const fakeApi = {
		on: (event, handler) => {
			handlers[event] = handlers[event] ?? [];
			handlers[event].push(handler);
			return () => {};
		},
		registerCommand: (name) => {
			commands.push(name);
		},
		registerTool: () => {},
		registerShortcut: () => {},
		registerFlag: () => {},
		registerProvider: () => {},
		unregisterProvider: () => {},
		registerVirtualModel: () => {},
		unregisterVirtualModel: () => {},
		registerMcpServer: () => {},
		unregisterMcpServer: () => {},
		registerMessageRenderer: () => {},
		registerEntryRenderer: () => {},
		registerToolRenderer: () => {},
		registerMarkdownTransformer: () => {},
		registerPendingNamespace: () => {},
		getPendingNamespaces: () => [],
		getCommands: () => [],
		getActiveTools: () => [],
		getAllTools: () => [],
		setActiveTools: () => {},
		sendMessage: () => {},
		sendUserMessage: () => {},
		appendEntry: () => {},
		appendUsage: () => {},
		setSessionName: () => {},
		getSessionName: () => undefined,
		setLabel: () => {},
		getSettings: () => ({ subagents: { agentOverrides: {} } }),
		setModel: () => Promise.resolve(true),
		getThinkingLevel: () => "off",
		setThinkingLevel: () => {},
		events: { on: () => () => {}, emit: () => {}, off: () => {} },
		exec: () => Promise.resolve({ stdout: "", stderr: "", code: 0, killed: false, truncated: false }),
	};

	const extension = jiti("../index.ts");
	extension.default(fakeApi);

	console.log("Registered commands:", commands.sort().join(", "));
	console.log("Registered events:", Object.keys(handlers).sort().join(", "));

	const expectedCommands = ["agents", "git", "project"];
	for (const cmd of expectedCommands) {
		if (!commands.includes(cmd)) {
			throw new Error(`Missing command: ${cmd}`);
		}
	}
	console.log("Extension loaded successfully.");
}

main().catch((err) => {
	console.error("Verification failed:", err);
	process.exit(1);
});
