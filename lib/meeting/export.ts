// lib/meeting/export.ts — the transcript and notes in the formats a visitor
// takes away: plain text, subtitles, markdown notes, JSON. Every builder is
// pure string work so the downloaded file is exactly what the page shows.

import type { TranscriptionResult } from "./engine";
import { chatGptPrompt } from "./notes";

export type ExportFormat = "txt" | "srt" | "vtt" | "md" | "json";

function stamp(seconds: number, comma: boolean): string {
  const total = Math.max(0, seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = Math.floor(total % 60);
  const ms = Math.round((total - Math.floor(total)) * 1000);
  const pad = (value: number, width = 2) => String(value).padStart(width, "0");
  const sep = comma ? "," : ".";
  return `${pad(h)}:${pad(m)}:${pad(s)}${sep}${pad(ms, 3)}`;
}

function shortStamp(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function lineFor(result: TranscriptionResult, segment: TranscriptionResult["segments"][number], withTime: boolean): string {
  const speaker = segment.speaker !== undefined && result.speakerLabels ? `Speaker ${segment.speaker + 1}: ` : "";
  return `${withTime ? `[${shortStamp(segment.start)}] ` : ""}${speaker}${segment.text}`;
}

export function buildExport(result: TranscriptionResult, format: ExportFormat): string {
  if (format === "json") {
    return JSON.stringify(
      {
        duration: result.duration,
        device: result.device,
        via: result.via,
        speakerLabels: result.speakerLabels,
        droppedSegments: result.droppedCount,
        segments: result.segments.map((segment) => ({
          start: Number(segment.start.toFixed(2)),
          end: Number(segment.end.toFixed(2)),
          speaker: segment.speaker,
          text: segment.text,
        })),
        notes: {
          keyPoints: result.notes.keyPoints.map((item) => ({ time: item.time, text: item.text })),
          actions: result.notes.actions.map((item) => ({ time: item.time, text: item.text })),
          decisions: result.notes.decisions.map((item) => ({ time: item.time, text: item.text })),
          questions: result.notes.questions.map((item) => ({ time: item.time, text: item.text })),
          keywords: result.notes.keywords,
        },
      },
      null,
      2,
    );
  }
  if (format === "txt") {
    return result.segments.map((segment) => lineFor(result, segment, false)).join("\n\n") + "\n";
  }
  if (format === "srt" || format === "vtt") {
    const body = result.segments.map((segment, index) => {
      const from = stamp(segment.start, format === "srt");
      const to = stamp(segment.end, format === "srt");
      const head = format === "srt" ? `${index + 1}\n${from} --> ${to}` : `${from} --> ${to}`;
      return `${head}\n${lineFor(result, segment, false)}`;
    });
    return (format === "vtt" ? "WEBVTT\n\n" : "") + body.join("\n\n") + "\n";
  }
  // markdown notes
  const notes = result.notes;
  const lines: string[] = [`# Meeting notes — ${shortStamp(result.duration)}`, ""];
  lines.push(`_${notes.words} words · ${notes.wpm} words/min · ${notes.speakerCount} speaker(s) · transcribed on ${result.via === "openai" ? "OpenAI" : "this device"}._`, "");
  if (notes.keyPoints.length) {
    lines.push("## Key moments", "");
    for (const item of notes.keyPoints) lines.push(`- [${shortStamp(item.time)}] ${item.text}`);
    lines.push("");
  }
  if (notes.actions.length) {
    lines.push("## Action items", "");
    for (const item of notes.actions) lines.push(`- [${shortStamp(item.time)}] ${item.text}`);
    lines.push("");
  }
  if (notes.decisions.length) {
    lines.push("## Decisions", "");
    for (const item of notes.decisions) lines.push(`- [${shortStamp(item.time)}] ${item.text}`);
    lines.push("");
  }
  if (notes.questions.length) {
    lines.push("## Open questions", "");
    for (const item of notes.questions) lines.push(`- [${shortStamp(item.time)}] ${item.text}`);
    lines.push("");
  }
  lines.push("## Transcript", "");
  for (const segment of result.segments) lines.push(lineFor(result, segment, true), "");
  return lines.join("\n");
}

export function fileNameFor(base: string, format: ExportFormat): string {
  const clean = (base || "meeting").replace(/\.[a-z0-9]{1,5}$/i, "").replace(/[^\w.-]+/g, "-").slice(0, 60) || "meeting";
  return `${clean}-transcript.${format}`;
}

export function downloadText(name: string, text: string, mime = "text/plain; charset=utf-8"): void {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export { chatGptPrompt };
