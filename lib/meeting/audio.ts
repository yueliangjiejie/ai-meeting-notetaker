// lib/meeting/audio.ts — client-side audio reading for the meeting transcriber.
// Decodes whatever the browser can decode (mp3, m4a, wav, webm, ogg, flac,
// the audio track of mp4/mov) to 16 kHz mono PCM, the sample rate Whisper
// expects. All of this runs on the visitor's own device.

export interface DecodedAudio {
  pcm: Float32Array;
  sampleRate: 16000;
  duration: number;
}

export class AudioDecodeError extends Error {
  readonly code = "decode_failed";
  constructor() {
    super("The browser could not decode this file's audio.");
  }
}

/**
 * Decode any supported container to 16 kHz mono. An empty recording (a WAV
 * whose data chunk holds zero frames — a file a browser records before any
 * sample arrived) decodes as empty audio, not as an error.
 */
export async function decodeToPcm16k(blob: Blob): Promise<DecodedAudio> {
  const bytes = await blob.arrayBuffer();
  const OfflineCtor = globalThis.OfflineAudioContext;
  if (!OfflineCtor) throw new AudioDecodeError();
  let buffer: AudioBuffer;
  try {
    const ctx = new OfflineCtor(1, 1, 16000);
    buffer = await ctx.decodeAudioData(bytes.slice(0));
  } catch {
    if (isEmptyWav(bytes)) return { pcm: new Float32Array(0), sampleRate: 16000, duration: 0 };
    throw new AudioDecodeError();
  }
  const channels = buffer.numberOfChannels;
  const length = buffer.length;
  const pcm = new Float32Array(length);
  for (let c = 0; c < channels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < length; i++) pcm[i] += data[i];
  }
  if (channels > 1) for (let i = 0; i < length; i++) pcm[i] /= channels;
  return { pcm, sampleRate: 16000, duration: length / 16000 };
}

/** True when the bytes are a RIFF/WAVE file whose data chunk holds no frames. */
function isEmptyWav(bytes: ArrayBuffer): boolean {
  if (bytes.byteLength < 12) return false;
  const view = new DataView(bytes);
  const tag = (offset: number, count: number) => {
    let text = "";
    for (let i = 0; i < count; i++) text += String.fromCharCode(view.getUint8(offset + i));
    return text;
  };
  // Some recorders corrupt even the format tag itself (byte flips in "WAVE")
  // or write junk before a proper chunk id, so a strict walk can run off the
  // rails. Decode has already failed at this point, so the only honest reading
  // left is the "data" chunk: scan for its id anywhere instead.
  if (tag(0, 4) !== "RIFF") return false;
  const raw = new Uint8Array(bytes);
  for (let offset = 12; offset + 4 <= raw.length; offset++) {
    if (raw[offset] === 0x64 && raw[offset + 1] === 0x61 && raw[offset + 2] === 0x74 && raw[offset + 3] === 0x61) {
      // The file ends inside the chunk header (the size field is cut off), so
      // no audio frames can follow — an empty recording either way.
      if (offset + 8 > raw.length) return true;
      const size = view.getUint32(offset + 4, true);
      // A declared payload larger than the bytes the file actually holds is a
      // truncated recording: no complete audio frame can remain in it, and
      // decode has already failed on whatever bytes are there.
      return size === 0 || size > raw.length - (offset + 8);
    }
  }
  return false;
}

/** Root-mean-square loudness of one slice — the silence gate before the model runs. */
export function sliceRms(pcm: Float32Array, startSample: number, endSample: number): number {
  const from = Math.max(0, Math.min(pcm.length, Math.floor(startSample)));
  const to = Math.max(from, Math.min(pcm.length, Math.ceil(endSample)));
  if (to === from) return 0;
  let sum = 0;
  for (let i = from; i < to; i++) sum += pcm[i] * pcm[i];
  return Math.sqrt(sum / (to - from));
}

/** A 30-second window counts as silence under −49 dBFS; the model would only invent text for it. */
export const SILENCE_RMS = 0.0035;

/** Peak envelope for the waveform strip: `bars` maxima, normalised to 0..1. */
export function waveformPeaks(pcm: Float32Array, bars: number): number[] {
  if (pcm.length === 0 || bars <= 0) return [];
  const size = pcm.length / bars;
  const peaks: number[] = [];
  let max = 0;
  for (let b = 0; b < bars; b++) {
    const from = Math.floor(b * size);
    const to = Math.min(pcm.length, Math.floor((b + 1) * size) + 1);
    let peak = 0;
    for (let i = from; i < to; i++) {
      const value = Math.abs(pcm[i]);
      if (value > peak) peak = value;
    }
    if (peak > max) max = peak;
    peaks.push(peak);
  }
  if (max <= 0) return peaks.map(() => 0);
  return peaks.map((peak) => Math.min(1, peak / max));
}
