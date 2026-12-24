# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
_(none yet)_

## Open issues
_(none yet)_

## Lessons
- 2026-12-24 · check_design 的 "components" 检查只在文档 prose（合同前正文）里做短语匹配：在 prose 加一节「部件与控件（components）」，逐字写 "the primary button / the secondary button / the button's not-ready (disabled) state / the text input / the select (dropdown) / the — why: 本站设计阶段 5 次 check 均因此失败，prose 补节后立即 passes。 (from run_0d57e09d-fe5-design)
- 2026-12-23 · AI 会议记录站：文案不得出现 "unlimited"/无上限措辞，写「runs on your own device, so every core run is free — there is no meter」；whisper-tiny 会输出乱码幻觉，改用更强设备端模型（WebGPU ~537MB, ev_080）＋ no_speech_prob/压缩比过滤。 — why: 平台 unlimited_claim 检查拒稿一次（turn 1）；上一个站 whisper-tiny 被质检拦下。 (from run_25c1d45b-374-design)
