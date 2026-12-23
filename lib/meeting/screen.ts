// lib/meeting/screen.ts — per-segment hallucination screening.
// Whisper under load invents text: repeated filler, subtitle-site banners,
// polite nothings over silence. Each segment is checked before it reaches the
// transcript; suspects are dropped so the visitor sees a gap, not gibberish.

export interface SegmentLike {
  speaker?: number;
  start: number;
  end: number;
  text: string;
  /** Whisper's own no-speech estimate when the path provides one (OpenAI). */
  noSpeechProb?: number;
}

/** Phrases the model prints when it has nothing: drop on sight. */
const SUSPECT_PATTERNS: RegExp[] = [
  /amara\.org/i,
  /thank you for watching/i,
  /please subscribe/i,
  /^\s*(?:mandarin\s+)?chinese\s+characters\s*$/i,
  /字幕|欢迎收看|请订阅|美人之美|下次再见/i,
  /^\W*$/,
];

/** Compression ratio like Whisper's own metric: raw bytes over deflate size. */
async function compressionRatio(text: string): Promise<number> {
  const raw = new TextEncoder().encode(text).length;
  if (raw === 0) return 0;
  const Ctor = (globalThis as { CompressionStream?: typeof CompressionStream }).CompressionStream;
  if (!Ctor) return wordRepetitionProxy(text);
  try {
    const stream = new Blob([text]).stream().pipeThrough(new Ctor("deflate"));
    const compressed = await new Response(stream).arrayBuffer();
    return raw / Math.max(1, compressed.byteLength);
  } catch {
    return wordRepetitionProxy(text);
  }
}

/** Fallback when CompressionStream is missing: flag only the obvious garble —
 * one word taking over half the passage. Varied English stays well clear of 2.4. */
function wordRepetitionProxy(text: string): number {
  const words = text.toLowerCase().match(/[a-z']+/g) ?? [];
  if (words.length < 6) return 1;
  const counts = new Map<string, number>();
  for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
  const top = Math.max(...counts.values());
  return top / words.length > 0.5 ? 3 : 1;
}

export interface ScreenOutcome<T extends SegmentLike> {
  kept: T[];
  dropped: T[];
}

/**
 * Screen one transcription pass's segments. `suspect` marks what was dropped;
 * the transcript renders a visible gap marker for it instead of the text.
 */
export async function screenSegments<T extends SegmentLike>(items: readonly T[]): Promise<ScreenOutcome<T>> {
  const kept: T[] = [];
  const dropped: T[] = [];
  const ratios = await Promise.all(items.map((item) => compressionRatio(item.text)));
  items.forEach((item, index) => {
    const text = item.text.trim();
    const ratio = ratios[index];
    const suspect =
      text.length < 3 ||
      SUSPECT_PATTERNS.some((pattern) => pattern.test(text)) ||
      (item.noSpeechProb !== undefined && item.noSpeechProb > 0.65) ||
      ratio > 2.4;
    if (suspect) dropped.push(item);
    else kept.push({ ...item, text });
  });
  return { kept, dropped };
}
