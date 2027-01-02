import { type CommandSpec, completeCommands } from "../commands/registry";

export const MAX_ROWS = 8;

export interface CompletionRow {
	name: string;
	description: string;
	selected: boolean;
}

/** State of the slash command list: what it offers and which entry is selected. */
export class CompletionMenu {
	private items: CommandSpec[] = [];
	private index = 0;
	private top = 0;

	get isOpen(): boolean {
		return this.items.length > 0;
	}

	update(input: string): void {
		this.items = completeCommands(input);
		this.index = 0;
		this.top = 0;
	}

	close(): void {
		this.update("");
	}

	/** Move the selection, wrapping around, and scroll so it stays visible. */
	move(delta: number): void {
		const count = this.items.length;
		if (count === 0) return;
		this.index = (this.index + delta + count) % count;
		if (this.index < this.top) this.top = this.index;
		if (this.index >= this.top + MAX_ROWS) this.top = this.index - MAX_ROWS + 1;
	}

	/**
	 * Text to put in the input line for the selected command, closing the list.
	 * A fully typed alias is kept as typed. Null when nothing is listed.
	 */
	accept(input: string): string | null {
		const spec = this.items[this.index];
		this.close();
		if (!spec) return null;
		const typed = input.toLowerCase();
		return `${spec.aliases?.includes(typed) ? typed : spec.name} `;
	}

	rows(): CompletionRow[] {
		return this.items.slice(this.top, this.top + MAX_ROWS).map((s, i) => ({
			name: s.name,
			description: s.description,
			selected: this.top + i === this.index,
		}));
	}
}
