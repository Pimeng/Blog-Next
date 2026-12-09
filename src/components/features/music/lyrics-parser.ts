import type { LyricLine, Track } from "./music-types";

const META_LINE_RE =
	/^(?:作词|作曲|编曲|词曲|填词|谱曲|原唱|翻唱|演唱|歌手|制作人?|监制|混音|母带|录音|和声|吉他|贝斯|鼓|键盘|弦乐|策划|统筹|出品|发行|词|曲|唱|编|混|OP|SP|Lyrics?\s*by|Composed\s*by|Arranged\s*by|Produced\s*by|Lyricist|Composer|Arranger|Producer|Vocal|Mixing|Mastering)\s*[:：]/i;

export function isMetaLine(text: string, track: Track | null): boolean {
	const trimmed = text.trim();
	if (!trimmed) return true;
	if (META_LINE_RE.test(trimmed)) return true;
	if (track?.name) {
		const lower = trimmed.toLowerCase();
		const nameLower = track.name.trim().toLowerCase();
		if (
			lower === nameLower ||
			(track.artist &&
				(lower === `${nameLower} - ${track.artist.trim().toLowerCase()}` ||
					lower === `${nameLower}-${track.artist.trim().toLowerCase()}`))
		) {
			return true;
		}
	}
	return false;
}

export function splitLyricAndTranslation(
	lines: LyricLine[],
	index: number,
	track: Track | null,
): { original: string; translation: string } {
	if (index < 0 || !lines[index]) {
		return { original: "", translation: "" };
	}

	// Case 1: Same-timestamp pair in LRC (original line followed by translated line)
	const curr = lines[index];
	const prev = index > 0 ? lines[index - 1] : null;
	if (prev && Math.abs(curr.time - prev.time) < 0.05) {
		const prevText = prev.text.trim();
		const currText = curr.text.trim();
		const prevValid = prevText && !isMetaLine(prevText, track);
		const currValid = currText && !isMetaLine(currText, track);
		if (prevValid && currValid && prevText !== currText) {
			return { original: prevText, translation: currText };
		}
	}

	const raw = curr.text.trim();
	if (!raw || isMetaLine(raw, track)) {
		return { original: "", translation: "" };
	}

	// Case 2: Meting inline translation format: "原歌词 (翻译)" or "原歌词（翻译）"
	const parenMatch = raw.match(/^(.+?)\s*[（(]([^()（）]{2,})[）)]$/);
	if (parenMatch) {
		const left = parenMatch[1].trim();
		const right = parenMatch[2].trim();
		const hasCjk = /[\u4e00-\u9fff]/.test(right);
		if (left && (hasCjk || right.length >= 6)) {
			return { original: left, translation: right };
		}
	}

	// Case 3: Slash-separated bilingual line: "Original / 中文翻译"
	const slashMatch = raw.match(/^(.+?)\s+\/\s+(.+)$/);
	if (slashMatch) {
		const left = slashMatch[1].trim();
		const right = slashMatch[2].trim();
		if (left.length >= 2 && right.length >= 2) {
			return { original: left, translation: right };
		}
	}

	return { original: raw, translation: "" };
}
