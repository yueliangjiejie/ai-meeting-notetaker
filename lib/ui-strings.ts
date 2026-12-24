// lib/ui-strings.ts — every word this site's own code writes for a visitor:
// tool labels, states, errors, form copy, chrome strings. Pages pass
// uiStringsFor(language) to client components as props; a client component
// never imports site config and never invents its own literals.

export const en = {
  lang: "en",
  skipToContent: "Skip to content",
  menuLabel: "Menu",
  navAria: "Site",
  // tool
  toolLabel: "Meeting transcriber",
  toolAria: "Meeting transcriber",
  dropTitle: "Drop a meeting recording here",
  dropHint: "Audio or video — MP3, M4A, WAV, WEBM, MOV. The file never leaves this device.",
  chooseFile: "Choose a recording",
  changeFile: "Choose a different recording",
  captureLabel: "Capture",
  captureRecord: "Record in browser",
  captureUpload: "Upload audio/video file",
  errorType: "That file is not audio or video — choose an MP3, M4A, WAV, WEBM, MOV or MP4 recording.",
  needFile: "No recording yet. Choose a recording — an MP3, M4A, WAV, WEBM, MOV or MP4 file, or switch to Record in browser.",
  recordStart: "Start recording",
  recordStop: "Stop recording",
  recordingTimer: "Recording",
  saveRecording: "Saving recording…",
  transcribe: "Transcribe",
  transcribeOpenai: "Transcribe with OpenAI",
  notReadyHint: "Choose a recording first",
  notReadyHintRecord: "Record a meeting first",
  workingHint: "Working — keep this tab open",
  progressLabel: "Transcription progress",
  statusReading: "Reading the audio…",
  statusModel: "Downloading the speech model — {pct}% ({loaded} of {total})",
  statusModelCached: "Preparing the speech model…",
  statusEngine: "Loading the speech engine — {pct}% ({loaded} of {total})",
  statusTranscribing: "Transcribing — pass {i} of {n} ({range})",
  statusLabeling: "Labeling speakers…",
  statusOpenai: "Transcribing with OpenAI…",
  statusDoneDevice: "Done — {duration} of audio transcribed in {elapsed} on this {device}.",
  statusDoneOpenai: "Done — {duration} of audio transcribed via OpenAI in {elapsed}.",
  deviceWebgpu: "device's GPU",
  deviceWasm: "browser (CPU)",
  privacyStrip: "Transcription runs on this device — nothing is uploaded. The first run downloads the speech model (about {size}) once into your browser cache.",
  // results
  noSpeech: "No speech detected",
  tabTranscript: "Transcript",
  tabNotes: "Notes",
  speaker: "Speaker {n}",
  speakerNote: "Speaker labels are best-effort guesses from voice pitch — check them against names.",
  droppedMarker: "unclear audio dropped",
  droppedNote: "{n} unclear passages were dropped — you see a gap instead of invented text.",
  timeRange: "{a}–{b}",
  resultAria: "Transcription result",
  // notes
  notesKeyPoints: "Key moments",
  notesSummary: "Summary",
  notesSummarySource: "Drafted from the transcript by OpenAI, from your key.",
  notesActions: "Action items",
  notesDecisions: "Decisions",
  notesQuestions: "Open questions",
  notesKeywords: "Keywords",
  notesEmpty: "Nothing extracted for this block yet.",
  statWords: "{n} words",
  statSpeakers: "{n} speakers",
  statPace: "{n} words/min",
  statDuration: "{duration} long",
  // exports
  exportCaption: "Export",
  exportTxt: "Text (.txt)",
  exportSrt: "Subtitles (.srt)",
  exportVtt: "Subtitles (.vtt)",
  exportMd: "Notes (.md)",
  exportJson: "Data (.json)",
  copyTranscript: "Copy transcript",
  copied: "Copied",
  slackToggle: "Send to Slack",
  slackSent: "Sent to Slack.",
  slackUrlLabel: "Slack address (hooks.slack.com/…)",
  slackSend: "Send",
  slackFail: "Slack could not post the message ({detail}). Copy the notes and paste them into Slack instead.",
  chatgptCopy: "Copy ChatGPT prompt",
  chatgptOpen: "Open ChatGPT",
  promptCopied: "Prompt copied — paste it into a new ChatGPT chat.",
  // options
  moreOptions: "More options",
  speakersToggle: "Speaker labels",
  openaiKeyLabel: "OpenAI key (optional)",
  openaiKeyHint: "For summaries and long files. Stored only in this browser; sent only to OpenAI.",
  useOpenAiToggle: "Transcribe with OpenAI instead of this device",
  summarize: "Summarize with OpenAI",
  summarizing: "Summarizing…",
  summarizeDone: "Summary drafted with OpenAI.",
  summarizeFail: "OpenAI could not summarize ({detail}).",
  // range
  rangeNeeded: "This browser has no GPU access for the large model, which handles recordings up to 2 hours; on CPU the limit is 5 minutes. Pick a range to transcribe now, or add an OpenAI key above and transcribe the whole file.",
  rangeLabel: "Transcribe range",
  rangeStart: "Start (min)",
  rangeEnd: "End (min)",
  rangePresetFirst5: "First 5 minutes",
  rangePresetWhole: "Whole recording",
  rangePresetWholeSlow: "Whole recording (CPU — over 5 min needs OpenAI)",
  // errors
  errorDecode: "This file's audio could not be read. Try MP3, M4A, WAV or WEBM.",
  errorModel: "The speech model could not download. Check your connection and try again.",
  errorEngine: "The speech engine could not load. Check your connection and try again.",
  errorTooLong: "That range is over this device's 5-minute CPU limit. Choose a shorter range, or transcribe with OpenAI (More options).",
  errorOpenai: "OpenAI could not transcribe the file ({detail}).",
  errorMic: "Microphone access was refused. Allow the microphone, or bring a file instead.",
  errorGpu: "The device's GPU dropped the run (out of memory). Try a shorter range.",
  errorTooLarge: "This file is larger than this device can decode. Trim it, or transcribe a range of a smaller export.",
  errorGeneric: "Something went wrong during transcription. Your file is still here — try again.",
  retry: "Try again",
  // contact form
  contactTitle: "Write to us",
  contactName: "Your name (optional)",
  contactEmail: "Your email",
  contactMessage: "Message",
  contactMessagePlaceholder: "What happened, what you expected, and the file name or page involved.",
  contactSubmit: "Send message",
  contactSending: "Sending…",
  contactOk: "Thanks — your message is stored and we will reply to {email}.",
  contactFail: "The message could not be stored ({detail}). Please try again.",
  contactErrEmail: "Enter the email we should reply to.",
  contactErrMessage: "Write a few words about what you need.",
  contactErrEmailFormat: "That email address doesn't look complete.",
  // pricing waitlist (same storage as the contact form)
  waitlistButton: "Join the waitlist",
  waitlistOk: "You are on the list — we will write to {email} when Pro opens.",
} as const;

export type UiStrings = typeof en;
export type StringKey = keyof UiStrings;

export function uiStringsFor(_language?: string): UiStrings {
  return en;
}

/** Fill a "{name}" template from this file with values. */
export function format(strings: UiStrings, key: StringKey, vars: Record<string, string | number>): string {
  let text = strings[key] as string;
  for (const [name, value] of Object.entries(vars)) {
    text = text.replaceAll(`{${name}}`, String(value));
  }
  return text;
}

/** 2:17 / 1:02:05 — the duration shape every readout on the site uses. */
export function fmtDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  if (m >= 60) {
    const h = Math.floor(m / 60);
    return `${h}:${String(m % 60).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }
  return `${m}:${String(r).padStart(2, "0")}`;
}
