import { describe, expect, test } from "bun:test";
import { EventEmitter } from "node:events";
import { callCount, spy, wasCalled } from "../../__tests__/spy-utils";
import { type OpenOverrides, openUrl } from "../open-url";

const TEST_URL = "https://example.com/issues/new";

/** A fake child process that reports "spawn" (started) or "error" (could not start). */
function fakeChild(outcome: "spawn" | "error") {
	const child = new EventEmitter() as EventEmitter & { unref: () => void };
	child.unref = () => {};
	queueMicrotask(() => {
		if (outcome === "spawn") child.emit("spawn");
		else child.emit("error", new Error("ENOENT"));
	});
	return child;
}

/** spawn() fake: commands listed in `missing` fail to start, everything else starts. */
function fakeSpawn(missing: string[] = []) {
	return spy<unknown[], unknown>((command: unknown) =>
		fakeChild(missing.includes(String(command)) ? "error" : "spawn"),
	);
}

function overrides(
	spawn: ReturnType<typeof fakeSpawn>,
	platform: string,
	env: NodeJS.ProcessEnv = {},
): OpenOverrides {
	return { spawn: spawn as unknown as OpenOverrides["spawn"], platform, env };
}

describe("openUrl", () => {
	test("opens the URL with `open` on macOS", async () => {
		const spawn = fakeSpawn();

		const result = await openUrl(TEST_URL, overrides(spawn, "darwin"));

		expect(result).toEqual({ success: true, method: "open" });
		expect(spawn.calls[0]?.[0]).toBe("open");
		expect(spawn.calls[0]?.[1]).toEqual([TEST_URL]);
	});

	test("opens the URL with xdg-open on Linux when a display is available", async () => {
		const spawn = fakeSpawn();

		const result = await openUrl(TEST_URL, overrides(spawn, "linux", { DISPLAY: ":0" }));

		expect(result).toEqual({ success: true, method: "xdg-open" });
		expect(spawn.calls[0]?.[0]).toBe("xdg-open");
	});

	test("does not try to open a browser on a headless Linux session", async () => {
		const spawn = fakeSpawn();

		const result = await openUrl(TEST_URL, overrides(spawn, "linux", {}));

		expect(result.success).toBe(false);
		expect(result.method).toBe("none");
		expect(wasCalled(spawn)).toBe(false);
	});

	test("prefers wslview inside WSL", async () => {
		const spawn = fakeSpawn();

		const result = await openUrl(
			TEST_URL,
			overrides(spawn, "linux", { WSL_DISTRO_NAME: "Ubuntu" }),
		);

		expect(result).toEqual({ success: true, method: "wslview" });
		expect(spawn.calls[0]?.[0]).toBe("wslview");
	});

	test("falls back to xdg-open when wslview is not installed", async () => {
		const spawn = fakeSpawn(["wslview"]);

		const result = await openUrl(
			TEST_URL,
			overrides(spawn, "linux", { WSL_DISTRO_NAME: "Ubuntu" }),
		);

		expect(result).toEqual({ success: true, method: "xdg-open" });
		expect(callCount(spawn)).toBe(2);
		expect(spawn.calls[1]?.[0]).toBe("xdg-open");
	});

	test("uses rundll32 on Windows", async () => {
		const spawn = fakeSpawn();

		const result = await openUrl(TEST_URL, overrides(spawn, "win32"));

		expect(result).toEqual({ success: true, method: "rundll32" });
		expect(spawn.calls[0]?.[1]).toEqual(["url.dll,FileProtocolHandler", TEST_URL]);
	});

	test("reports failure, without throwing, when no launcher can start", async () => {
		const spawn = fakeSpawn(["xdg-open"]);

		const result = await openUrl(TEST_URL, overrides(spawn, "linux", { DISPLAY: ":0" }));

		expect(result.success).toBe(false);
		expect(result.method).toBe("none");
		expect(result.error).toContain("ENOENT");
	});

	test("reports failure when spawn itself throws", async () => {
		const spawn = spy<unknown[], unknown>(() => {
			throw new Error("boom");
		});

		const result = await openUrl(TEST_URL, overrides(spawn, "darwin"));

		expect(result.success).toBe(false);
		expect(result.error).toContain("boom");
	});

	test("reports failure on a platform it does not know", async () => {
		const spawn = fakeSpawn();

		const result = await openUrl(TEST_URL, overrides(spawn, "freebsd"));

		expect(result.success).toBe(false);
		expect(wasCalled(spawn)).toBe(false);
	});

	test("only opens https URLs", async () => {
		for (const url of ["http://example.com", "file:///etc/passwd", "javascript:alert(1)", ""]) {
			const spawn = fakeSpawn();

			const result = await openUrl(url, overrides(spawn, "darwin"));

			expect(result.success).toBe(false);
			expect(wasCalled(spawn)).toBe(false);
		}
	});

	test("starts the launcher detached and without a shell", async () => {
		const spawn = fakeSpawn();

		await openUrl(TEST_URL, overrides(spawn, "darwin"));

		const options = spawn.calls[0]?.[2] as { detached?: boolean; stdio?: string; shell?: boolean };
		expect(options.detached).toBe(true);
		expect(options.stdio).toBe("ignore");
		expect(options.shell).toBeUndefined();
	});
});
