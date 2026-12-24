// lib/meeting/openai.ts — the visitor's own OpenAI key, used for two things:
// transcribing files the device cannot (long recordings when the browser has
// no GPU access) and drafting the summary. The key sits in the visitor's
// localStorage; requests go browser → OpenAI; this site's server never sees
// the key, the audio or the transcript.

import { screenSegments } from "./screen";
import type { Segment } from "./engine";

const OPENAI_MAX_BYTES = 25 * 1024 * 1024;

export class OpenAiError extends Error {
  constructor(readonly code: "openai_error" | "openai_too_large", readonly detail: string) {
    super(detail);
  }
}

function authHeaders(key: string): HeadersInit {
  return { Authorization: `Bearer ${key}` };
}

async function detailOf(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: { message?: string } };
    return body?.error?.message?.slice(0, 160) ?? `HTTP ${response.status}`;
  } catch {
    return `HTTP ${response.status}`;
  }
}

/** Transcribe a file with whisper-1; segments carry OpenAI's own no-speech estimates for screening. */
export async function transcribeWithOpenAI(file: Blob, apiKey: string, opts: { translate?: boolean } = {}): Promise<Segment[]> {
  if (file.size > OPENAI_MAX_BYTES) throw new OpenAiError("openai_too_large", `File is ${Math.round(file.size / 1048576)} MB; OpenAI accepts 25 MB.`);
  const endpoint = opts.translate ? "https://api.openai.com/v1/audio/translations" : "https://api.openai.com/v1/audio/transcriptions";
  const form = new FormData();
  const name = file instanceof File && file.name ? file.name : "recording.webm";
  const type = file.type || "audio/webm";
  form.append("file", file instanceof File ? file : new File([file], name, { type }));
  form.append("model", "whisper-1");
  form.append("response_format", "verbose_json");
  let response: Response;
  try {
    response = await fetch(endpoint, { method: "POST", headers: authHeaders(apiKey), body: form });
  } catch (error) {
    throw new OpenAiError("openai_error", String((error as Error)?.message ?? error));
  }
  if (!response.ok) throw new OpenAiError("openai_error", await detailOf(response));
  const data = (await response.json()) as {
    text: string;
    duration?: number;
    segments?: { start: number; end: number; text: string; no_speech_prob?: number }[];
  };
  const raw: Segment[] = (data.segments ?? [{ start: 0, end: data.duration ?? 0, text: data.text }]).map((segment) => ({
    start: segment.start,
    end: segment.end,
    text: segment.text,
    noSpeechProb: segment.no_speech_prob,
  }));
  const screened = await screenSegments(raw);
  return [...screened.dropped.map((segment) => ({ ...segment, suspect: true })), ...screened.kept].sort((a, b) => a.start - b.start);
}

/** Draft the summary paragraph with gpt-4o-mini. */
export async function summarizeWithOpenAI(transcriptText: string, apiKey: string): Promise<string> {
  let response: Response;
  try {
    response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { ...authHeaders(apiKey), "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.2,
        messages: [
          { role: "system", content: "You summarise meeting transcripts. Reply with one short paragraph: what the meeting was about and what it settled. Plain text, no headings." },
          { role: "user", content: transcriptText.slice(0, 24000) },
        ],
      }),
    });
  } catch (error) {
    throw new OpenAiError("openai_error", String((error as Error)?.message ?? error));
  }
  if (!response.ok) throw new OpenAiError("openai_error", await detailOf(response));
  const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  const text = data.choices?.[0]?.message?.content?.trim() ?? "";
  if (!text) throw new OpenAiError("openai_error", "Empty summary response");
  return text;
}
