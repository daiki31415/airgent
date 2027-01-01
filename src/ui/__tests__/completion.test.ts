import { describe, expect, test } from "bun:test";
import { COMMAND_SPECS } from "../../commands/registry";
import { CompletionMenu, MAX_ROWS } from "../completion";

const selected = (menu: CompletionMenu) => menu.rows().find((r) => r.selected)?.name;

describe("CompletionMenu", () => {
	test("offers every command for a bare slash", () => {
		const menu = new CompletionMenu();
		menu.update("/");
		expect(menu.rows()).toHaveLength(MAX_ROWS);
	});

	test("stays closed for plain text, paths and arguments", () => {
		const menu = new CompletionMenu();
		for (const input of ["", "hello", "/etc/hosts", "/model planner", "/help "]) {
			menu.update(input);
			expect(menu.isOpen).toBe(false);
		}
	});

	test("wraps around and scrolls to keep the selection visible", () => {
		const menu = new CompletionMenu();
		menu.update("/");
		menu.move(-1);
		expect(selected(menu)).toBe(COMMAND_SPECS.at(-1)?.name);
		menu.move(1);
		expect(selected(menu)).toBe(COMMAND_SPECS[0]?.name);
	});

	test("accept fills in the selected command", () => {
		const menu = new CompletionMenu();
		menu.update("/he");
		expect(menu.accept("/he")).toBe("/help ");
		expect(menu.isOpen).toBe(false);
	});

	test("accept confirms a fully typed command or alias without renaming it", () => {
		const menu = new CompletionMenu();
		for (const input of ["/help", "/exit"]) {
			menu.update(input);
			expect(menu.accept(input)).toBe(`${input} `);
		}
	});
});
