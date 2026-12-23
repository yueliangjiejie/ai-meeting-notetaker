"use client";
// The tool's result: transcript and notes on two toggles, the stats line, and
// every way out — five downloads, copy, a Slack webhook the visitor pastes,
// and a ChatGPT prompt. Rendered only once a result exists; an empty, silent
// recording shows "No speech detected" and nothing else.

import { useMemo, useState } from "react";
import { fmtClock } from "@/lib/meeting/clock";
import { buildExport, chatGptPrompt, downloadText, fileNameFor } from "@/lib/meeting/export";
import type { TranscriptionResult } from "@/lib/meeting/engine";
import type { NoteItem } from "@/lib/meeting/notes";
import { format, type UiStrings } from "@/lib/ui-strings";

const join = (...names: Array<string | false | null | undefined>) => names.filter(Boolean).join(" ");

const FORMATS = [
  { id: "txt", key: "exportTxt" },
  { id: "srt", key: "exportSrt" },
  { id: "vtt", key: "exportVtt" },
  { id: "md", key: "exportMd" },
  { id: "json", key: "exportJson" },
] as const;

type FormatId = (typeof FORMATS)[number]["id"];

type Paragraph = { speaker?: number; start: number; end: number; texts: string[] };

export function ToolResult({ result, strings: s, summary }: { result: TranscriptionResult; strings: UiStrings; summary?: string | null }) {
  const [tab, setTab] = useState<"transcript" | "notes">("transcript");
  const [copied, setCopied] = useState(false);
  const [promptCopied, setPromptCopied] = useState(false);
  const [slackOpen, setSlackOpen] = useState(false);
  const [slackUrl, setSlackUrl] = useState("");
  const [slackState, setSlackState] = useState<{ ok?: string; fail?: string; busy?: boolean }>({});

  const transcriptText = useMemo(
    () => result.segments.map((segment) => segment.text.trim()).join(" ").replace(/\s+/g, " "),
    [result],
  );

  const paragraphs = useMemo<Paragraph[]>(() => {
    const out: Paragraph[] = [];
    for (const segment of result.segments) {
      const last = out[out.length - 1];
      if (last && last.speaker === segment.speaker) {
        last.texts.push(segment.text.trim());
        last.end = segment.end;
      } else {
        out.push({ speaker: segment.speaker, start: segment.start, end: segment.end, texts: [segment.text.trim()] });
      }
    }
    return out;
  }, [result]);

  function download(id: FormatId) {
    const text = buildExport(result, id);
    downloadText(fileNameFor("meeting", id), text);
  }

  async function copyTranscript() {
    try {
      await navigator.clipboard.writeText(transcriptText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard refused — the buttons stay usable */
    }
  }

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(chatGptPrompt(transcriptText, Math.round(result.duration)));
      setPromptCopied(true);
      window.setTimeout(() => setPromptCopied(false), 4000);
    } catch {
      /* clipboard refused */
    }
  }

  async function sendSlack() {
    if (!slackUrl.trim() || slackState.busy) return;
    setSlackState({ busy: true });
    const notes = buildExport(result, "md");
    const text = `${notes}\n\nTranscript:\n${transcriptText.slice(0, 3500)}`;
    try {
      const reply = await fetch(slackUrl.trim(), {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify({ text }),
      });
      if (reply.ok) {
        setSlackState({ ok: s.slackSent });
      } else {
        setSlackState({ fail: format(s, "slackFail", { detail: `HTTP ${reply.status}` }) });
      }
    } catch {
      setSlackState({ fail: format(s, "slackFail", { detail: "network" }) });
    }
  }

  return (
    <div className="tool-result" data-tool-output role="region" aria-label={s.resultAria}>
      {result.segments.length === 0 ? (
        <p className="no-speech" role="status">{s.noSpeech}</p>
      ) : (
        <>
          <div className="result-tabs">
            <button type="button" className={join("tab-btn", tab === "transcript" && "tab-on")} aria-pressed={tab === "transcript"} onClick={() => setTab("transcript")}>
              {s.tabTranscript}
            </button>
            <button type="button" className={join("tab-btn", tab === "notes" && "tab-on")} aria-pressed={tab === "notes"} onClick={() => setTab("notes")}>
              {s.tabNotes}
            </button>
          </div>

          {tab === "transcript" ? (
            <div className="transcript">
              {paragraphs.map((paragraph, index) => (
                <p key={index} className="transcript-p" data-speaker={paragraph.speaker ?? "x"}>
                  {paragraph.speaker !== undefined ? (
                    <span className="speaker-tag">{format(s, "speaker", { n: paragraph.speaker + 1 })}</span>
                  ) : null}
                  <span className="transcript-time">{fmtClock(paragraph.start)}</span>
                  <span className="transcript-text">{paragraph.texts.join(" ")}</span>
                </p>
              ))}
              {result.speakerLabels ? <p className="hint speaker-note">{s.speakerNote}</p> : null}
            </div>
          ) : (
            <div className="notes">
              {summary ? (
                <section className="note-block">
                  <h4>{s.notesSummary}</h4>
                  <p>{summary}</p>
                  <p className="hint">{s.notesSummarySource}</p>
                </section>
              ) : null}
              <NoteBlock title={s.notesKeyPoints} items={result.notes.keyPoints} strings={s} />
              <NoteBlock title={s.notesActions} items={result.notes.actions} strings={s} />
              <NoteBlock title={s.notesDecisions} items={result.notes.decisions} strings={s} />
              <NoteBlock title={s.notesQuestions} items={result.notes.questions} strings={s} />
              {result.notes.keywords.length > 0 ? (
                <p className="note-keywords">
                  <strong>{s.notesKeywords}: </strong>
                  {result.notes.keywords.map((keyword) => keyword.word).join(", ")}
                </p>
              ) : null}
            </div>
          )}

          <div className="result-stats">
            <span>{format(s, "statWords", { n: result.notes.words })}</span>
            <span>{format(s, "statSpeakers", { n: result.notes.speakerCount })}</span>
            <span>{format(s, "statPace", { n: result.notes.wpm })}</span>
            <span>{format(s, "statDuration", { duration: fmtClock(result.duration) })}</span>
          </div>

          {result.droppedCount > 0 ? <p className="dropped-line">{format(s, "droppedNote", { n: result.droppedCount })}</p> : null}

          <div className="export-row">
            <span className="export-caption">{s.exportCaption}</span>
            <div className="export-buttons">
              {FORMATS.map((entry) => (
                <button key={entry.id} type="button" className="btn btn-quiet" onClick={() => download(entry.id)}>
                  {s[entry.key]}
                </button>
              ))}
            </div>
            <div className="export-buttons">
              <button type="button" className="btn btn-quiet" aria-pressed={copied} onClick={copyTranscript}>
                {copied ? s.copied : s.copyTranscript}
              </button>
              <button type="button" className="btn btn-quiet" aria-expanded={slackOpen} aria-controls="slack-panel" onClick={() => setSlackOpen((open) => !open)}>
                {s.slackToggle}
              </button>
              <button type="button" className="btn btn-quiet" aria-pressed={promptCopied} onClick={copyPrompt}>
                {s.chatgptCopy}
              </button>
              <a className="btn btn-quiet" href="https://chatgpt.com/" target="_blank" rel="noreferrer">
                {s.chatgptOpen}
              </a>
            </div>
            {promptCopied ? (
              <p className="hint form-status-ok" role="status">{s.promptCopied}</p>
            ) : null}
            {slackOpen ? (
              <div className="slack-panel" id="slack-panel">
                <label className="label" htmlFor="slack-url">{s.slackUrlLabel}</label>
                <div className="slack-line">
                  <input
                    id="slack-url"
                    className="field-input"
                    type="url"
                    placeholder="https://hooks.slack.com/services/…"
                    value={slackUrl}
                    onChange={(event) => setSlackUrl(event.target.value)}
                  />
                  <button type="button" className="btn btn-secondary" data-busy={slackState.busy || undefined} disabled={!slackUrl.trim() || Boolean(slackState.busy)} onClick={sendSlack}>
                    {s.slackSend}
                  </button>
                </div>
                {slackState.ok ? <p className="hint form-status-ok" role="status">{slackState.ok}</p> : null}
                {slackState.fail ? <p className="error-line" role="status">{slackState.fail}</p> : null}
              </div>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}

function NoteBlock({ title, items, strings }: { title: string; items: NoteItem[]; strings: UiStrings }) {
  return (
    <section className="note-block">
      <h4>{title}</h4>
      {items.length === 0 ? (
        <p className="hint">{strings.notesEmpty}</p>
      ) : (
        <ul>
          {items.map((item, index) => (
            <li key={index}>
              <span className="note-time">{fmtClock(item.time)}</span>
              {item.speaker !== undefined ? (
                <span className="speaker-tag">{format(strings, "speaker", { n: item.speaker + 1 })}</span>
              ) : null}
              <span>{item.text}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
