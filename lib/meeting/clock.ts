// lib/meeting/clock.ts — one clock format for every time the tool prints:
// "1:07" for a position, the same for durations, and "0:12–0:48" for spans.

export function fmtClock(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  const whole = Math.round(safe);
  const minutes = Math.floor(whole / 60);
  const rest = String(whole % 60).padStart(2, "0");
  return `${minutes}:${rest}`;
}

export function fmtSpan(from: number, to: number): string {
  return `${fmtClock(from)}–${fmtClock(to)}`;
}
