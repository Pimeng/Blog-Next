export function keepFocusInDialog(dialog: HTMLElement, event: KeyboardEvent) {
	if (event.key !== "Tab") return;
	const controls = dialog.querySelectorAll<HTMLElement>(
		"a[href], button:enabled, input:enabled",
	);
	const first = controls[0];
	const last = controls[controls.length - 1];
	if (document.activeElement === (event.shiftKey ? first : last)) {
		event.preventDefault();
		(event.shiftKey ? last : first)?.focus();
	}
}
