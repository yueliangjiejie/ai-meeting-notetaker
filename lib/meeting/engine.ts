// lib/meeting/engine.ts — the transcription orchestrator. Runs entirely in
// the visitor's browser: decode on-device, Whisper large-v3-turbo through
// transformers.js (WebGPU q4f16, falling back to CPU uint8 for recordings of
// five minutes or less), a silence gate before each 30-second pass, and
// per-segment hallucination screening after it. Nothing here uploads audio.

import { decodeToPcm16k, sliceRms, SILENCE_RMS, waveformPeaks } from "./audio";
import { screenSegments } from "./screen";
import { assignSpeakers } from "./speakers";
import { buildNotes } from "./notes";
import type { MeetingNotes } from "./notes";

export const MODEL_ID = "onnx-community/whisper-large-v3-turbo";
export const MODEL_REVISION = "360ebcde2559d60bb474678be3c1de9ef347d01a";
export const MODEL_SIZE_WEBGPU_MB = 537;
export const MODEL_SIZE_WASM_MB = 1010;
/** The pinned onnxruntime-web JSEP engine binary, split into parts under /onnx/. */
export const ENGINE_WASM_MB = 28;
const ENGINE_WASM_SHA256 = "62ff86b2f2fa3a79eb87a7e4720e8ea9051942bf975f314181bf7dcef2feac06";
export const WASM_MAX_SECONDS = 300; // CPU fallback serves recordings up to 5 minutes
export const WEBGPU_MAX_SECONDS = 7200; // and the GPU path up to 2 hours
const WINDOW_SECONDS = 30;
const MAX_DECODE_BYTES = 500 * 1024 * 1024;

export interface Segment {
  start: number;
  end: number;
  text: string;
  speaker?: number;
  suspect?: boolean;
  noSpeechProb?: number;
}

export interface TranscriptionResult {
  segments: Segment[];
  droppedCount: number;
  silentWindows: number;
  duration: number;
  device: "webgpu" | "wasm" | "openai";
  via: "device" | "openai";
  speakerLabels: boolean;
  elapsedMs: number;
  notes: MeetingNotes;
  peaks: number[];
}

export type EngineEvent =
  | { type: "decoded"; duration: number; webgpu: boolean; peaks: number[] }
  | { type: "download"; pct: number; loadedMb: number; totalMb: number }
  | { type: "engine"; pct: number; loadedMb: number; totalMb: number }
  | { type: "model-ready" }
  | { type: "window"; index: number; total: number; from: number; to: number }
  | { type: "segments"; segments: Segment[]; dropped: Segment[] }
  | { type: "labeling" };

export class EngineError extends Error {
  constructor(readonly code: string, message?: string) {
    super(message ?? code);
  }
}

export async function hasWebGPU(): Promise<boolean> {
  const gpu = (navigator as { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
  if (!gpu) return false;
  try {
    return Boolean(await gpu.requestAdapter());
  } catch {
    return false;
  }
}

export interface RunOptions {
  speakerLabels: boolean;
  range?: { start: number; end: number } | null;
}

interface AsrOutput {
  text: string;
  chunks?: { text: string; timestamp: [number, number | null] }[];
}

type AsrPipeline = (audio: Float32Array, options?: Record<string, unknown>) => Promise<AsrOutput>;

let cachedPipeline: AsrPipeline | null = null;
let cachedDevice: "webgpu" | "wasm" | null = null;

let ortRuntimePromise: Promise<unknown> | null = null;

/**
 * Load the self-hosted onnxruntime engine: the pinned JSEP binary is split into
 * parts under /onnx/ (a file over the 25 MiB static limit ships in pieces), the
 * page joins them, verifies the pinned sha256, and hands the bytes straight to
 * onnxruntime-web as wasmBinary so nothing is fetched from a CDN at runtime.
 */
function loadOrtRuntime(emit: (event: EngineEvent) => void): Promise<unknown> {
  if (!ortRuntimePromise) {
    ortRuntimePromise = (async () => {
      const manifestReply = await fetch("/onnx/manifest.json");
      if (!manifestReply.ok) throw new EngineError("engine_load_failed", `manifest HTTP ${manifestReply.status}`);
      const manifest = (await manifestReply.json()) as { bytes: number; sha256: string; parts: { file: string; bytes: number }[] };
      let loaded = 0;
      const chunks: Uint8Array[] = [];
      let nextEmit = 0;
      for (const part of manifest.parts) {
        const reply = await fetch(`/onnx/${part.file}`);
        if (!reply.ok || !reply.body) throw new EngineError("engine_load_failed", `engine part HTTP ${reply.status}`);
        const reader = reply.body.getReader();
        const blocks: Uint8Array[] = [];
        let got = 0;
        for (;;) {
          const step = await reader.read();
          if (step.done) break;
          blocks.push(step.value);
          got += step.value.byteLength;
          loaded += step.value.byteLength;
          const now = Date.now();
          if (now - nextEmit > 200 || loaded >= manifest.bytes) {
            nextEmit = now;
            emit({
              type: "engine",
              pct: Math.min(99, Math.round((loaded / manifest.bytes) * 100)),
              loadedMb: Math.round(loaded / 1048576),
              totalMb: Math.round(manifest.bytes / 1048576),
            });
          }
        }
        const block = new Uint8Array(got);
        let offset = 0;
        for (const piece of blocks) {
          block.set(piece, offset);
          offset += piece.byteLength;
        }
        chunks.push(block);
      }
      const joined = new Uint8Array(manifest.bytes);
      let offset = 0;
      for (const chunk of chunks) {
        joined.set(chunk, offset);
        offset += chunk.byteLength;
      }
      const digest = await crypto.subtle.digest("SHA-256", joined);
      const hex = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
      if (hex !== ENGINE_WASM_SHA256 || hex !== manifest.sha256) {
        throw new EngineError("engine_corrupt", "engine checksum mismatch");
      }
      const tf = await import("@huggingface/transformers");
      tf.env.allowLocalModels = false;
      const onnxWasm = tf.env.backends.onnx.wasm as { wasmPaths?: string; wasmBinary?: Uint8Array };
      onnxWasm.wasmPaths = "/onnx/";
      onnxWasm.wasmBinary = joined;
      emit({
        type: "engine",
        pct: 100,
        loadedMb: Math.round(manifest.bytes / 1048576),
        totalMb: Math.round(manifest.bytes / 1048576),
      });
      return tf;
    })();
  }
  return ortRuntimePromise;
}

async function loadPipeline(webgpu: boolean, emit: (event: EngineEvent) => void): Promise<AsrPipeline> {
  const device = webgpu ? "webgpu" : "wasm";
  if (cachedPipeline && cachedDevice === device) return cachedPipeline;
  await loadOrtRuntime(emit);
  const totals = new Map<string, number>();
  const loadedMap = new Map<string, number>();
  const progress_callback = (progress: { status: string; file?: string; loaded?: number; total?: number }) => {
    if (progress.status === "progress" && progress.file) {
      if (progress.total) totals.set(progress.file, progress.total);
      if (progress.loaded !== undefined) loadedMap.set(progress.file, progress.loaded);
      let sumLoaded = 0;
      let sumTotal = 0;
      for (const [file, fileTotal] of totals) {
        sumTotal += fileTotal;
        sumLoaded += Math.min(loadedMap.get(file) ?? 0, fileTotal);
      }
      if (sumTotal > 0) {
        emit({
          type: "download",
          pct: Math.min(99, Math.round((sumLoaded / sumTotal) * 100)),
          loadedMb: Math.round(sumLoaded / 1048576),
          totalMb: Math.round(sumTotal / 1048576),
        });
      }
    }
  };
  const tf = await import("@huggingface/transformers");
  tf.env.allowLocalModels = false;
  let pipeline: AsrPipeline;
  try {
    const created = await tf.pipeline("automatic-speech-recognition", MODEL_ID, {
      device,
      dtype: webgpu ? { encoder_model: "q4f16", decoder_model_merged: "q4f16" } : "uint8",
      revision: MODEL_REVISION,
      progress_callback,
    });
    pipeline = created as unknown as AsrPipeline;
  } catch (error) {
    const message = String((error as Error)?.message ?? error);
    if (/out of memory|allocation|device lost/i.test(message)) throw new EngineError("gpu_dropped", message);
    throw new EngineError("model_download_failed", message);
  }
  cachedPipeline = pipeline;
  cachedDevice = device;
  emit({ type: "model-ready" });
  return pipeline;
}

/** Run one transcription. Throws EngineError with a short code on failure. */
export async function runTranscription(file: Blob, options: RunOptions, emit: (event: EngineEvent) => void): Promise<TranscriptionResult> {
  const startedAt = performance.now();
  if (file.size > MAX_DECODE_BYTES) throw new EngineError("file_too_large");
  const audio = await decodeToPcm16k(file);
  const webgpu = await hasWebGPU();
  const peaks = waveformPeaks(audio.pcm, 120);
  emit({ type: "decoded", duration: audio.duration, webgpu, peaks });

  const from = Math.max(0, options.range?.start ?? 0);
  const to = Math.min(audio.duration, options.range?.end ?? audio.duration);
  const span = to - from;
  const device: TranscriptionResult["device"] = webgpu ? "webgpu" : "wasm";
  if (audio.duration > 0 && span > (webgpu ? WEBGPU_MAX_SECONDS : WASM_MAX_SECONDS)) {
    throw new EngineError(webgpu ? "range_too_long" : "too_long_for_device");
  }

  // An empty or fully silent recording: no speech detected, honestly.
  if (audio.duration <= 0) {
    return finish([], { droppedCount: 0, silentWindows: 0, duration: 0, device, peaks, startedAt, options, pcm: audio.pcm });
  }

  const pipeline = await loadPipeline(webgpu, emit);
  const windows: { from: number; to: number }[] = [];
  for (let start = from; start < to - 0.01; start += WINDOW_SECONDS) {
    windows.push({ from: start, to: Math.min(to, start + WINDOW_SECONDS) });
  }

  const segments: Segment[] = [];
  let droppedCount = 0;
  let silentWindows = 0;
  for (let index = 0; index < windows.length; index++) {
    const window = windows[index];
    emit({ type: "window", index: index + 1, total: windows.length, from: window.from, to: window.to });
    const fromSample = Math.floor(window.from * 16000);
    const toSample = Math.ceil(window.to * 16000);
    if (sliceRms(audio.pcm, fromSample, toSample) < SILENCE_RMS) {
      silentWindows++;
      continue;
    }
    const slice = audio.pcm.slice(fromSample, toSample);
    let output: AsrOutput;
    try {
      output = await pipeline(slice, { return_timestamps: true });
    } catch (error) {
      const message = String((error as Error)?.message ?? error);
      if (/out of memory|allocation|device lost|abort/i.test(message)) throw new EngineError("gpu_dropped", message);
      throw new EngineError("transcription_failed", message);
    }
    const raw: Segment[] = (output.chunks ?? [{ text: output.text, timestamp: [0, slice.length / 16000] }])
      .filter((chunk) => Boolean(chunk.text?.trim()))
      .map((chunk) => ({
        start: window.from + (chunk.timestamp[0] ?? 0),
        end: window.from + (chunk.timestamp[1] ?? slice.length / 16000),
        text: chunk.text,
      }));
    const screened = await screenSegments(raw);
    droppedCount += screened.dropped.length;
    for (const segment of screened.dropped) segments.push({ ...segment, suspect: true });
    segments.push(...screened.kept);
    emit({ type: "segments", segments: screened.kept, dropped: screened.dropped });
  }
  segments.sort((a, b) => a.start - b.start);
  return finish(segments, { droppedCount, silentWindows, duration: audio.duration, device, peaks, startedAt, options, pcm: audio.pcm });
}

function finish(
  segments: Segment[],
  context: { droppedCount: number; silentWindows: number; duration: number; device: TranscriptionResult["device"]; peaks: number[]; startedAt: number; options: RunOptions; pcm: Float32Array },
): TranscriptionResult {
  const speakerLabels = context.options.speakerLabels;
  if (speakerLabels) assignSpeakers(segments, context.pcm);
  return {
    segments,
    droppedCount: context.droppedCount,
    silentWindows: context.silentWindows,
    duration: context.duration,
    device: context.device,
    via: "device",
    speakerLabels,
    elapsedMs: Math.round(performance.now() - context.startedAt),
    notes: buildNotes(segments, context.duration),
    peaks: context.peaks,
  };
}
