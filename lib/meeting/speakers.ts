// lib/meeting/speakers.ts — best-effort speaker attribution from voice pitch.
// A lightweight diarizer: each segment's median fundamental frequency is
// estimated by autocorrelation, then segments are assigned to one of two
// rolling pitch centroids. It is a guess and the interface says so; a shared
// conference-room microphone makes two voices look like one, which the tips
// section warns about.

import type { SegmentLike } from "./screen";

const SR = 16000;
const FRAME = 800; // 50 ms
const MIN_LAG = Math.floor(SR / 400); // 400 Hz
const MAX_LAG = Math.floor(SR / 70); // 70 Hz

/** Assign `speaker` (0 or 1) to each segment, in place. Unvoiced segments keep the current speaker. */
export function assignSpeakers(segments: SegmentLike[], pcm: Float32Array): void {
  if (segments.length === 0) return;
  if (segments.length === 1) {
    segments[0].speaker = 0;
    return;
  }
  let centroid0: number | null = null;
  let centroid1: number | null = null;
  let current = 0;
  for (const segment of segments) {
    const pitch = medianPitch(pcm, segment.start, segment.end);
    if (pitch <= 0) {
      segment.speaker = current;
      continue;
    }
    const feature = Math.log2(pitch / 100); // octaves above 100 Hz
    if (centroid0 === null) {
      centroid0 = feature;
      segment.speaker = current = 0;
      continue;
    }
    if (centroid1 === null && Math.abs(feature - centroid0) > 0.25) {
      centroid1 = feature;
      segment.speaker = current = 1;
      continue;
    }
    const d0 = Math.abs(feature - centroid0);
    const d1 = centroid1 === null ? Number.POSITIVE_INFINITY : Math.abs(feature - centroid1);
    current = d0 <= d1 ? 0 : 1;
    segment.speaker = current;
    const target = current === 0 ? centroid0 : (centroid1 as number);
    const blended = target * 0.85 + feature * 0.15;
    if (current === 0) centroid0 = blended;
    else centroid1 = blended;
  }
}

/** Median fundamental frequency over a segment's middle two seconds; 0 when the voice is unclear. */
function medianPitch(pcm: Float32Array, startSec: number, endSec: number): number {
  const from = Math.max(0, Math.floor(startSec * SR));
  const to = Math.min(pcm.length, Math.ceil(endSec * SR));
  const span = to - from;
  if (span < SR / 2) return 0;
  const midStart = from + Math.max(0, Math.floor((span - 2 * SR) / 2));
  const midEnd = Math.min(to, midStart + 2 * SR);
  const step = Math.max(FRAME, Math.floor((midEnd - midStart - FRAME) / 8 / FRAME) * FRAME || FRAME);
  const found: number[] = [];
  for (let offset = midStart; offset + FRAME <= midEnd && found.length < 8; offset += step) {
    const pitch = framePitch(pcm, offset);
    if (pitch > 0) found.push(pitch);
  }
  if (found.length < 2) return 0;
  found.sort((a, b) => a - b);
  return found[Math.floor(found.length / 2)];
}

/** Normalised autocorrelation pitch of one 50 ms frame; 0 when unvoiced. */
function framePitch(pcm: Float32Array, offset: number): number {
  let energy = 0;
  for (let i = offset; i < offset + FRAME; i++) energy += pcm[i] * pcm[i];
  const rms = Math.sqrt(energy / FRAME);
  if (rms < 0.012) return 0;
  let bestLag = 0;
  let bestR = 0;
  for (let lag = MIN_LAG; lag <= MAX_LAG; lag++) {
    let num = 0;
    let denA = 0;
    let denB = 0;
    for (let i = offset; i < offset + FRAME - lag; i++) {
      num += pcm[i] * pcm[i + lag];
      denA += pcm[i] * pcm[i];
      denB += pcm[i + lag] * pcm[i + lag];
    }
    const r = num / Math.sqrt(denA * denB || 1e-9);
    if (r > bestR) {
      bestR = r;
      bestLag = lag;
    }
  }
  return bestR > 0.35 ? SR / bestLag : 0;
}
