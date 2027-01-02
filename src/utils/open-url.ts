import { spawn as _spawn } from "node:child_process";

export type OpenMethod = "open" | "wslview" | "xdg-open" | "rundll32" | "none";

export interface OpenResult {
	success: boolean;
	method: OpenMethod;
	error?: string;
}

/** @internal Dependency overrides for testing */
export interface OpenOverrides {
	spawn?: typeof _spawn;
	platform?: string;
	env?: NodeJS.ProcessEnv;
}

type Launcher = { command: string; args: string[]; method: OpenMethod };

/** If neither "spawn" nor "error" is reported within this time, assume the launcher started. */
const SPAWN_TIMEOUT_MS = 1500;

function launchersFor(url: string, platform: string, env: NodeJS.ProcessEnv): Launcher[] {
	if (platform === "darwin") {
		return [{ command: "open", args: [url], method: "open" }];
	}
	if (platform === "win32") {
		return [
			{ command: "rundll32", args: ["url.dll,FileProtocolHandler", url], method: "rundll32" },
		];
	}
	if (platform === "linux") {
		const isWsl = Boolean(env.WSL_DISTRO_NAME || env.WSL_INTEROP);
		const hasDisplay = Boolean(env.DISPLAY || env.WAYLAND_DISPLAY);
		const launchers: Launcher[] = [];
		if (isWsl) launchers.push({ command: "wslview", args: [url], method: "wslview" });
		if (isWsl || hasDisplay) {
			launchers.push({ command: "xdg-open", args: [url], method: "xdg-open" });
		}
		return launchers;
	}
	return [];
}

/** Start a launcher detached from the TUI and report whether it could be started. */
function trySpawn(
	spawn: typeof _spawn,
	launcher: Launcher,
): Promise<{ ok: boolean; error?: string }> {
	return new Promise((resolve) => {
		let child: ReturnType<typeof _spawn> | undefined;
		let timer: ReturnType<typeof setTimeout> | undefined;
		let settled = false;
		const finish = (result: { ok: boolean; error?: string }) => {
			if (settled) return;
			settled = true;
			clearTimeout(timer);
			if (result.ok) child?.unref();
			resolve(result);
		};
		timer = setTimeout(() => finish({ ok: true }), SPAWN_TIMEOUT_MS);
		try {
			child = spawn(launcher.command, launcher.args, { stdio: "ignore", detached: true });
			child.once("error", (err) => finish({ ok: false, error: String(err) }));
			child.once("spawn", () => finish({ ok: true }));
		} catch (err) {
			finish({ ok: false, error: String(err) });
		}
	});
}

/**
 * Open an https URL in the user's default browser.
 * Never throws: when no browser can be started the result says so, and the caller
 * is expected to show the URL instead.
 */
export async function openUrl(url: string, overrides?: OpenOverrides): Promise<OpenResult> {
	if (!url.startsWith("https://")) {
		return { success: false, method: "none", error: "Only https URLs can be opened" };
	}
	const spawn = overrides?.spawn ?? _spawn;
	const platform = overrides?.platform ?? process.platform;
	const env = overrides?.env ?? process.env;

	const launchers = launchersFor(url, platform, env);
	if (launchers.length === 0) {
		return { success: false, method: "none", error: "No way to open a browser here" };
	}

	let lastError: string | undefined;
	for (const launcher of launchers) {
		const result = await trySpawn(spawn, launcher);
		if (result.ok) return { success: true, method: launcher.method };
		lastError = result.error;
	}
	return { success: false, method: "none", error: lastError };
}
