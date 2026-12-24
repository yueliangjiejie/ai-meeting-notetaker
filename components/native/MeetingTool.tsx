"use client";
// The meeting tool's console. Pick a recording (or record one in the browser),
// transcribe it on this device — Whisper large-v3-turbo through transformers.js
// on the GPU when the browser offers it, WASM with a five-minute range
// otherwise — label the speakers, and hand the result to ToolResult. The only
// network calls are the one-time model download, the visitor's own OpenAI key,
// and a Slack webhook they paste themselves.

import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { Dropzone, Field, Fields, PrimaryAction, ToolFrame } from "@/components/Layout";
import { fmtClock, fmtSpan } from "@/lib/meeting/clock";
import {
  EngineError,
  hasWebGPU,
  runTranscription,
  type EngineEvent,
  type RunOptions,
  type TranscriptionResult,
} from "@/lib/meeting/engine";
import { buildNotes } from "@/lib/meeting/notes";
import { OpenAiError, summarizeWithOpenAI, transcribeWithOpenAI } from "@/lib/meeting/openai";
import { format, type UiStrings } from "@/lib/ui-strings";
import { ToolResult } from "./ToolResult";

const join = (...names: Array<string | false | null | undefined>) => names.filter(Boolean).join(" ");

type Phase = "idle" | "need" | "recording" | "saving" | "working" | "done" | "error";

const KEY_STORAGE = "meeting-openai-key";
const WAVE_BARS = 48;

export function MeetingTool({ strings: s, initialMode = "upload" }: { strings: UiStrings; initialMode?: "upload" | "record" }) {
  const [file, setFile] = useState<File | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [result, setResult] = useState<TranscriptionResult | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [tabError, setTabError] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [pct, setPct] = useState<number | null>(null);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [download, setDownload] = useState<{ pct: number; loadedMb: number; totalMb: number } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [mode, setMode] = useState<"upload" | "record">(initialMode);
  const [recordedSeconds, setRecordedSeconds] = useState(0);
  const [speakers, setSpeakers] = useState(true);
  const [openaiKey, setOpenaiKey] = useState("");
  const [useOpenAi, setUseOpenAi] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [sumState, setSumState] = useState<{ ok?: string; fail?: string }>({});
  const [rangeNeeded, setRangeNeeded] = useState(false);
  const [rangeStart, setRangeStart] = useState("0");
  const [rangeEnd, setRangeEnd] = useState("5");
  const fileRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    hasWebGPU().then((value) => setWebgpu(value)).catch(() => setWebgpu(false));
  }, []);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY_STORAGE);
      if (saved) setOpenaiKey(saved);
    } catch {
      /* private mode: the key just is not remembered */
    }
  }, []);
  useEffect(() => {
    try {
      if (openaiKey) localStorage.setItem(KEY_STORAGE, openaiKey);
      else localStorage.removeItem(KEY_STORAGE);
    } catch {
      /* private mode */
    }
  }, [openaiKey]);
  useEffect(() => {
    if (phase !== "recording") return;
    const id = window.setInterval(() => setRecordedSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  const [webgpu, setWebgpu] = useState<boolean | null>(null);

  const onEvent = useCallback(
    (event: EngineEvent) => {
      if (event.type === "decoded") {
        setPeaks(event.peaks);
        setPct(null);
        setStatus(s.statusReading);
      } else if (event.type === "engine") {
        setDownload({ pct: event.pct, loadedMb: event.loadedMb, totalMb: event.totalMb });
        setPct(Math.round(event.pct));
        setStatus(
          format(s, "statusEngine", {
            pct: Math.round(event.pct),
            loaded: `${event.loadedMb.toFixed(0)} MB`,
            total: `${event.totalMb.toFixed(0)} MB`,
          }),
        );
      } else if (event.type === "download") {
        setDownload({ pct: event.pct, loadedMb: event.loadedMb, totalMb: event.totalMb });
        setPct(Math.round(event.pct));
        setStatus(
          format(s, "statusModel", {
            pct: Math.round(event.pct),
            loaded: `${event.loadedMb.toFixed(0)} MB`,
            total: `${event.totalMb.toFixed(0)} MB`,
          }),
        );
      } else if (event.type === "window") {
        setDownload(null);
        setPct(Math.round((event.index / event.total) * 100));
        setStatus(format(s, "statusTranscribing", { i: event.index, n: event.total, range: fmtSpan(event.from, event.to) }));
      }
    },
    [s],
  );

  function isMedia(file: File) {
    if (file.type) return file.type.startsWith("audio/") || file.type.startsWith("video/");
    return /\.(mp3|m4a|wav|webm|ogg|oga|aac|flac|mov|mp4|m4v|mkv)$/i.test(file.name);
  }

  function pick(picked: File) {
    if (!isMedia(picked)) {
      setTabError(s.errorType);
      setPhase("need");
      return;
    }
    setFile(picked);
    setResult(null);
    setSummary(null);
    setTabError(null);
    setRangeNeeded(false);
    setPct(null);
    setPeaks([]);
    setPhase("idle");
  }

  function onPick(event: ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files?.[0];
    if (picked) pick(picked);
    event.target.value = "";
  }

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const type = recorder.mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type });
        const extension = type.includes("mp4") ? "m4a" : "webm";
        const recorded = new File([blob], `browser-recording.${extension}`, { type });
        pick(recorded);
        setMode("upload");
        setRecordedSeconds(0);
      };
      recorderRef.current = recorder;
      recorder.start(1000);
      setRecordedSeconds(0);
      setPhase("recording");
    } catch {
      setTabError(s.errorMic);
      setPhase("error");
    }
  }

  function stopRecording() {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      setPhase("saving");
      recorderRef.current.stop();
    } else {
      setPhase("idle");
    }
  }

  function parsedRange(): { start: number; end: number } | null {
    if (!rangeNeeded) return null;
    const start = Number.parseFloat(rangeStart);
    const end = Number.parseFloat(rangeEnd);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
    return { start: Math.max(0, start) * 60, end: end * 60 };
  }

  function messageFor(error: unknown): string {
    if (error instanceof OpenAiError) return format(s, "errorOpenai", { detail: error.message });
    if (error instanceof EngineError) {
      const lines: Record<string, string> = {
        gpu_dropped: s.errorGpu,
        model_download_failed: s.errorModel,
        engine_load_failed: s.errorEngine,
        engine_corrupt: s.errorEngine,
        file_too_large: s.errorTooLarge,
        range_too_long: s.errorTooLong,
        too_long_for_device: s.errorTooLong,
        transcription_failed: s.errorGeneric,
      };
      return lines[error.code] ?? s.errorGeneric;
    }
    return s.errorDecode;
  }

  async function transcribe() {
    if (!file) {
      if (phase === "need") return; // the answer naming what is needed is already showing
      setTabError(null);
      setResult(null);
      setPhase("need");
      return;
    }
    if (phase === "working") return;
    setPhase("working");
    setTabError(null);
    setResult(null);
    setSummary(null);
    setSumState({});
    setPeaks([]);
    setPct(null);
    setDownload(null);
    setStatus(useOpenAi && openaiKey.trim() ? s.statusOpenai : s.statusReading);
    try {
      if (useOpenAi && openaiKey.trim()) {
        const startedAt = performance.now();
        const segments = await transcribeWithOpenAI(file, openaiKey.trim());
        const duration = segments.length ? segments[segments.length - 1].end : 0;
        setResult({
          segments,
          droppedCount: 0,
          silentWindows: 0,
          duration,
          device: "wasm",
          via: "openai",
          speakerLabels: false,
          elapsedMs: Math.round(performance.now() - startedAt),
          notes: buildNotes(segments, duration),
          peaks: [],
        });
      } else {
        const options: RunOptions = { speakerLabels: speakers };
        const range = parsedRange();
        if (range) options.range = range;
        const done = await runTranscription(file, options, onEvent);
        setResult(done);
      }
      setPhase("done");
    } catch (error) {
      if (error instanceof EngineError && error.code === "too_long_for_device") setRangeNeeded(true);
      setTabError(messageFor(error));
      setPhase("error");
    }
  }

  async function summarize() {
    if (!result || !openaiKey.trim() || summarizing) return;
    setSummarizing(true);
    setSumState({});
    try {
      const text = result.segments.map((segment) => segment.text.trim()).join(" ");
      const made = await summarizeWithOpenAI(text, openaiKey.trim());
      setSummary(made);
      setSumState({ ok: s.summarizeDone });
    } catch (error) {
      const detail = error instanceof Error ? error.message : "error";
      setSumState({ fail: format(s, "summarizeFail", { detail }) });
    } finally {
      setSummarizing(false);
    }
  }

  function progressBars() {
    const source = peaks.length ? peaks : [];
    return Array.from({ length: WAVE_BARS }, (_, index) => {
      const raw = source.length
        ? source[Math.floor((index / WAVE_BARS) * source.length)]
        : 0.3 + 0.25 * Math.sin(index / 3);
      const height = Math.max(8, Math.min(100, raw * 100));
      const on = pct !== null ? (index / WAVE_BARS) * 100 <= pct : false;
      return <span key={index} className={on ? "on" : undefined} style={{ height: `${Math.round(height)}%` }} />;
    });
  }

  const optionsPanel = (
    <Fields columns={2}>
      <Field label={s.openaiKeyLabel}>
          <input className="field-input" type="password" value={openaiKey} placeholder="sk-…" autoComplete="off" onChange={(event) => setOpenaiKey(event.target.value)} />
          <span className="hint">{s.openaiKeyHint}</span>
        </Field>
      <div className="option-toggles">
        <label className="check">
          <input type="checkbox" checked={speakers} onChange={(event) => setSpeakers(event.target.checked)} />
          <span>{s.speakersToggle}</span>
        </label>
        <label className="check">
          <input type="checkbox" checked={useOpenAi} onChange={(event) => setUseOpenAi(event.target.checked)} />
          <span>{s.useOpenAiToggle}</span>
        </label>
        {result && openaiKey.trim() ? (
          <button type="button" className="btn btn-quiet" data-busy={summarizing || undefined} onClick={summarize}>
            {summarizing ? s.summarizing : s.summarize}
          </button>
        ) : null}
        {sumState.ok ? <p className="hint form-status-ok" role="status">{sumState.ok}</p> : null}
        {sumState.fail ? <p className="error-line" role="status">{sumState.fail}</p> : null}
      </div>
    </Fields>
  );

  const rangePanel = (
    <div className="range-panel">
      <p className="hint">{s.rangeNeeded}</p>
      <Fields columns={3}>
        <Field label={s.rangeStart}>
          <input className="field-input" type="number" min={0} step={1} value={rangeStart} onChange={(event) => setRangeStart(event.target.value)} />
        </Field>
        <Field label={s.rangeEnd}>
          <input className="field-input" type="number" min={1} step={1} value={rangeEnd} onChange={(event) => setRangeEnd(event.target.value)} />
        </Field>
        <div className="range-presets">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setRangeNeeded(true);
              setRangeStart("0");
              setRangeEnd("5");
            }}
          >
            {s.rangePresetFirst5}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setRangeNeeded(false);
              setRangeStart("0");
              setRangeEnd("5");
            }}
          >
            {webgpu === false ? s.rangePresetWholeSlow : s.rangePresetWhole}
          </button>
        </div>
      </Fields>
    </div>
  );

  const doneLine = result
    ? result.via === "openai"
      ? format(s, "statusDoneOpenai", { duration: fmtClock(result.duration), elapsed: fmtClock(result.elapsedMs / 1000) })
      : format(s, "statusDoneDevice", {
          duration: fmtClock(result.duration),
          elapsed: fmtClock(result.elapsedMs / 1000),
          device: result.device === "webgpu" ? s.deviceWebgpu : s.deviceWasm,
        })
    : "";

  const stateName =
    phase === "working" ? "working" : phase === "done" ? "success" : phase === "need" ? "result" : phase === "error" ? "error" : "idle";

  return (
    <ToolFrame
      id="transcriber"
      label={s.toolAria}
      state={stateName}
      error={phase === "error" && tabError ? "transcription" : undefined}
      options={optionsPanel}
      optionsLabel={s.moreOptions}
    >
      <div className="tool-flow" data-capability="meeting-transcriber" data-operation="transcribe" data-state={stateName}>
      <div className="capture-row">
        <Field label={s.captureLabel}>
          <select
            className="field-select"
            id="mode"
            name="mode"
            data-tool-input="mode"
            value={mode}
            onChange={(event) => setMode(event.target.value === "record" ? "record" : "upload")}
          >
            <option value="record">{s.captureRecord}</option>
            <option value="upload">{s.captureUpload}</option>
          </select>
        </Field>
      </div>

      {mode === "upload" ? (
        <div
          className={join("drop-outer", dragOver && "drop-over")}
          onDragOver={(event) => {
            event.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragOver(false);
            const dropped = event.dataTransfer.files?.[0];
            if (dropped) pick(dropped);
          }}
        >
          <Dropzone over={dragOver} file={<input ref={fileRef} type="file" id="filein" name="filein" data-tool-input="filein" accept="audio/*,video/*" onChange={onPick} />} choose={file ? s.changeFile : s.chooseFile}>
            <strong className="drop-title">{file ? file.name : s.dropTitle}</strong>
            <span className="drop-hint">{file ? `${(file.size / 1048576).toFixed(1)} MB` : s.dropHint}</span>
          </Dropzone>
        </div>
      ) : (
        <button
          type="button"
          className={join("record-btn", "record-full", (phase === "recording" || phase === "saving") && "recording")}
          onClick={phase === "recording" || phase === "saving" ? stopRecording : startRecording}
          aria-pressed={phase === "recording"}
        >
          <span className="record-dot" aria-hidden="true" />
          <span className="record-label">{phase === "saving" ? s.saveRecording : phase === "recording" ? s.recordStop : s.recordStart}</span>
          {phase === "recording" ? <span className="record-timer">{fmtClock(recordedSeconds)}</span> : null}
        </button>
      )}

      {rangeNeeded ? rangePanel : null}

      <PrimaryAction
        data-jtbd-action="transcribe"
        data-tool-primary="true"
        data-busy={phase === "working" || undefined}
        onClick={phase === "recording" || phase === "saving" ? stopRecording : transcribe}
        aria-disabled={phase === "working" || undefined}
        data-not-ready={!file || undefined}
        hint={phase === "working" ? s.workingHint : undefined}
      >
        {file
          ? useOpenAi && openaiKey.trim()
            ? s.transcribeOpenai
            : s.transcribe
          : mode === "record"
            ? s.notReadyHintRecord
            : s.notReadyHint}
      </PrimaryAction>

      {tabError || (!file && phase !== "recording" && phase !== "saving") ? (
        tabError ? (
          <p className="error-line" role="alert" data-tool-output>
            {tabError}
          </p>
        ) : (
          <p className="hint" role="status" data-tool-output>
            {mode === "record" ? s.notReadyHintRecord : s.needFile}
          </p>
        )
      ) : null}

      {phase === "working" ? (
        <div className="tool-progress">
          <div className="wave-strip" role="progressbar" aria-label={s.progressLabel} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct ?? undefined}>
            {progressBars()}
          </div>
          <p className="status-line" role="status">{status}</p>
        </div>
      ) : null}

      {result ? (
        <>
          <ToolResult result={result} strings={s} summary={summary} />
          <p className="hint done-line" role="status">{doneLine}</p>
        </>
      ) : null}

      <p className="privacy-strip">{format(s, "privacyStrip", { size: "537 MB" })}</p>
      </div>
    </ToolFrame>
  );
}
