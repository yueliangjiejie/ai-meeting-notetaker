// lib/meeting/notes.ts — the rule-based meeting-notes extraction.
// Without an OpenAI key the tool scans the transcript for explicit
// commitments, decisions and questions — a simplification, and the interface
// says so. Every block quotes the meeting's own words with a time and
// speaker, so a reader can check each line against the recording.

import type { Segment } from "./engine";

export interface NoteItem {
  time: number;
  speaker?: number;
  text: string;
}

export interface MeetingNotes {
  keyPoints: NoteItem[];
  actions: NoteItem[];
  decisions: NoteItem[];
  questions: NoteItem[];
  keywords: { word: string; count: number }[];
  words: number;
  wpm: number;
  speakerCount: number;
}

const ACTION_PATTERN =
  /\b(?:[A-Z][a-z]+|i|we|you|he|she|they|someone)\s+(?:will|'ll|shall|'?s going to)\b|\bneed(?:s)? to\b|\bmake sure\b|\bfollow(?:\s|-)?up\b|\btake care of\b|\bsend(?:s)?\b.*\bby\b|\bshare\b.*\bby\b|\bcirculate\b|\bown(?:s)?\b.*\btask\b/i;
const DECISION_PATTERN =
  /\bwe(?:'ll| will|'ve| have)?\s+(?:decided|agreed|go with|gone with|settled|settle on|approved|signed off)\b|\bthe decision is\b|\bfinal call\b|\bdecision(?:s)? (?:made|today)\b|\blet'?s (?:go with|lock (?:it )?in)\b/i;

const STOPWORDS = new Set(
  ("about above after again against all also am an and any are as at be because been before being below between both but by " +
    "can cannot could did do does doing down during each few for from further had has have having he her here hers herself " +
    "him himself his how i if in into is it its itself just like me more most my myself no nor not of off on once only or " +
    "other our ours ourselves out over own same she should so some such than that the their theirs them themselves then " +
    "there these they this those through to too under until up very was we were what when where which while who whom why " +
    "will with would you your yours yourself yourselves going wanna gonna okay ok yeah yes really actually basically " +
    "literally maybe kind sort thing things stuff sure right good great well let lets us").split(" "),
);

function sentencesOf(segment: Segment): { text: string; time: number; speaker?: number }[] {
  const raw = segment.text.replace(/\s+/g, " ").trim();
  if (!raw) return [];
  const parts = raw.split(/(?<=[.!?])\s+(?=[A-Z"“])/g);
  return parts
    .map((text) => text.trim())
    .filter((text) => text.length > 0)
    .map((text) => ({ text, time: segment.start, speaker: segment.speaker }));
}

export function buildNotes(segments: readonly Segment[], duration: number): MeetingNotes {
  const sentences = segments.flatMap(sentencesOf);
  const words = segments.reduce((count, segment) => count + (segment.text.match(/\S+/g)?.length ?? 0), 0);
  const speakers = new Set(segments.map((segment) => segment.speaker).filter((speaker) => speaker !== undefined));
  const minutes = Math.max(duration / 60, 1 / 60);

  // Key moments: the longest sentence of each slice of the meeting.
  const slices = Math.max(1, Math.min(6, Math.ceil(duration / 120)));
  const keyPoints: NoteItem[] = [];
  for (let slice = 0; slice < slices; slice++) {
    const from = (duration / slices) * slice;
    const to = (duration / slices) * (slice + 1);
    const inSlice = sentences.filter((sentence) => sentence.time >= from && sentence.time < to);
    const best = inSlice.filter((sentence) => sentence.text.length <= 280).sort((a, b) => b.text.length - a.text.length)[0];
    if (best) keyPoints.push(best);
  }

  const matches = (pattern: RegExp) =>
    sentences
      .filter((sentence) => pattern.test(sentence.text) && sentence.text.length <= 320)
      .slice(0, 8) as NoteItem[];

  const counts = new Map<string, number>();
  for (const sentence of sentences) {
    for (const word of sentence.text.toLowerCase().match(/[a-z][a-z'-]{3,}/g) ?? []) {
      if (STOPWORDS.has(word)) continue;
      counts.set(word, (counts.get(word) ?? 0) + 1);
    }
  }
  const keywords = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 8)
    .map(([word, count]) => ({ word, count }));

  return {
    keyPoints,
    actions: matches(ACTION_PATTERN),
    decisions: matches(DECISION_PATTERN),
    questions: sentences.filter((sentence) => sentence.text.includes("?")).slice(0, 8) as NoteItem[],
    keywords,
    words,
    wpm: Math.round(words / minutes),
    speakerCount: speakers.size,
  };
}

/** The prompt the ChatGPT handoff copies: the whole transcript, plus what to do with it. */
export function chatGptPrompt(transcriptText: string, durationSeconds: number): string {
  return [
    "Here is a transcript of a meeting",
    `(about ${Math.max(1, Math.round(durationSeconds / 60))} minutes long). Please:`,
    "1. Write a short summary paragraph of what the meeting was about and what it settled.",
    "2. List every action item with its owner and deadline when the transcript names one.",
    "3. List the decisions made, in the meeting's own words.",
    "4. List open questions that were raised but left unanswered.",
    "",
    "TRANSCRIPT:",
    transcriptText,
  ].join("\n");
}
