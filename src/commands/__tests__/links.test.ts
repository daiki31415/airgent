import { describe, expect, test } from "bun:test";
import { openUrl } from "../../utils/open-url";
import { ISSUE_URL } from "../links";

describe("ISSUE_URL", () => {
	test("is an https URL that openUrl will accept", async () => {
		expect(ISSUE_URL.startsWith("https://")).toBe(true);

		// openUrl rejects anything but https before it spawns a process, so this
		// would fail if someone changed the constant to a URL that cannot be opened.
		const result = await openUrl(ISSUE_URL, {
			spawn: (() => {
				throw new Error("not reached in this test");
			}) as never,
			platform: "freebsd",
		});
		expect(result.error).not.toBe("Only https URLs can be opened");
	});
});
