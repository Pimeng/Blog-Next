export function generatePageNumbers(
	current: number,
	total: number,
): (number | "...")[] {
	const delta = 2;
	if (total <= 7) {
		const range: number[] = [];
		for (let i = 1; i <= total; i++) {
			range.push(i);
		}
		return range;
	}

	const rangeWithDots: (number | "...")[] = [];
	const left = Math.max(2, current - delta);
	const right = Math.min(total - 1, current + delta);

	rangeWithDots.push(1);
	if (left > 2) {
		rangeWithDots.push("...");
	}
	for (let i = left; i <= right; i++) {
		rangeWithDots.push(i);
	}
	if (right < total - 1) {
		rangeWithDots.push("...");
	}
	if (total > 1) {
		rangeWithDots.push(total);
	}

	return rangeWithDots;
}
