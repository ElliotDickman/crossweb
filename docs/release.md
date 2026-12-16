# Release evidence · 2026-12-16

Release status remains open. The matrix in coverage.md distinguishes browser evidence from external verification. The Stage headings in handoff.md identify implementation increments.

## Timing probe

Run npm run build, then node tests/bench.mjs. The production browser measurement on Windows, Intel Core i9-13900K, headless Chromium 160.0.8195.19 used a blank 15×15 grid, 40 generated key events and a deterministic 400,000-row synthetic list. Row i is its six-character padded base-26 representation with score i modulo 101. Query 00?0?? requests the first page. No seed or solver budget is used in this probe.

Metric | Observed
---|---
Key event to second animation frame, p95 | 34.2 ms
Cold worker request including copy, indexing and lookup | 366.2 ms
Warm worker response, p95 of 20 requests | 1.0 ms
Worker termination call, idle | 0.1 ms

The second frame approximates paint. The typing run precedes indexing. The worker times exclude UI debounce and rendering. An idle termination call does not measure Stop under load. Keep Mac targets, peak memory, isolated indexing time, cancel acknowledgment and 1, 10 and 60 second fill quality runs open. Sample-only list data cannot establish production fill quality.

## Manual release sequence

1. Record the Mac, OS, current Safari and Chrome versions, VoiceOver settings, device, list source, permission and size. Keep real unpublished files under private/. Collect a Compiler pair and an independent PUZ with baseline screenshots and expected fields.
2. Repeat the interaction table and gates in CROSSWORD-PLAN.md. Exercise the profile with browser zoom, trackpad, VoiceOver, keyboard-only block and clue edits, failed save, downloads, offline restart and a waiting app update. Confirm recovery on the same origin and no lost edit.
3. Import, edit, export and reopen in the original programs. Review unsupported elements and compare clue order, references, style, progress and checksums. Then test the 21×21 ordered themes, two corners, alternatives and locked outside cells with real lists.
4. Verify the exact text revision against Issue 9. Compare rasterized PDFs to approved pages, inspect extracted text, and print from Preview at actual size. Check each category and destination against the official portal before enabling any publisher profile. Never submit a test file.
5. Record timing distributions and pass or fail observations in this document, then update the matrix. No external release or publication is part of this checkout.
