# Stage 8 handoff

E3 adds View → All caps. The localStorage key `allCaps` defaults to on. The editor formats fill at display time and keeps original puzzle data. Typecheck, catalog lint, production build, 29 unit tests and 111 browser checks passed. See tests/gate.spec.mjs for mixed case, lock, rebus, reload and download checks.

E2 editor changes passed typecheck, catalog lint, build, 29 unit tests and 108 Playwright checks with two workers (1.3 minutes). See README for navigation and the side pane. A three-worker Firefox run timed out waiting for local saving and exposed a separate online removal race. The online test now delays the local link lookup and verifies that removal waits. Online fixtures use mocked accounts. Physical iOS, Mac and VoiceOver checks remain open. No visual puzzle browser was requested.

On 2026-12-17 the deployed puzzle list returned HTTP 500 before authentication. Locally, @vercel/node 41.0.2 emitted JavaScript that imported missing native.ts and model.ts files. Keep rewriteRelativeImportExtensions enabled in tsconfig.json. The rebuilt handler returns 401 without credentials. tests/api-build.test.mjs checks startup without Vite. After the next deployment, check /api/puzzles?offset=0 for 401 when signed out, then sign in and open File → Online puzzles to verify the production database connection. No interface text changed.

Cloud integration passed typecheck, catalog lint, production build, 27 unit tests and 99 Playwright checks (53.9 seconds). The two database connection strings were absent from the built JavaScript.

See README for local and Vercel settings. Neon main has managed Auth and the private table from db/puzzles.sql. The live localhost Chromium checks used one test account for email registration and two more for cloud isolation. The generated accounts remain signed out. Email verification was off. The cloud test saved, edited, reopened and removed its test puzzle. The second account could neither list nor access it. A stale update returned 409. Routine Playwright runs mock sign-in and storage. The live Google flow reached Google with the shared client. Consent and production callbacks remain open. Vercel project access returned 403. No deployment was made.

The active linked puzzle resumes pending saves after reconnect or local reopen. No background queue runs for closed projects. Local IndexedDB data remains accessible across sign-outs. API checks use the signed Neon subject and expected account, and all writes to existing rows compare revisions. An issued token can remain valid until expiry after sign-out. Verify deployed API routing, trusted origins, Google credentials, mobile browser session persistence and cross-device recovery before release.

Read AGENTS.md and CROSSWORD-PLAN.md. See docs/release.md, coverage.md and formats.md. The editor builds and runs. Local commits are implementation milestones. Release approval is open.

The mobile adjustment passed typecheck, catalog lint, build, 27 unit tests and 87 Playwright tests (49.0 seconds), including 18 mobile checks. For E1m, run `npm run test:e2e -- tests/mobile.spec.mjs`. The tests simulate visual viewport changes. Check Chrome and Safari on an iPhone with the system keyboard and VoiceOver. Tap the last square, type, change direction, dismiss with both Done and the system control, reopen and rotate. Check the selection and draft in the clue dialog and the word filter with browser bars expanded and collapsed. Try dictation and Backspace. Pinch and pan the grid, then use Fit. Check that a pinch with Block tool on leaves the grid unchanged. Record the device and browser versions before closing this gate.

The isolated install under private/integration passed npm ci, typecheck, catalog lint, production build and all 66 Playwright checks (22 per engine, 39.6 seconds). After the fill adjustment, typecheck, catalog lint, build, 27 unit tests and 69 browser tests (39.8 seconds) passed, including the synthetic two-corner and resumable worker tests. Repeat the clean check outside a running Windows dev server because it can hold esbuild open. The WebKit drag race was reproduced by releasing the pointer immediately after a four-cell preview. tests/gate.spec.mjs now checks the same four cells after release. Production offline tests reopen the puzzle and exercise both workers.

The next unpassed external check is F2 with independent Compiler XML and expected screenshots. Limit adapter work to src/xml.ts, src/exchange.ts, tests and the evidence table unless a verified mismatch requires a model change. For local work prioritize W3 list scale and A4 background analysis. A Stop request during automatic or regional search suspends the worker's in-memory decision stack. Resume continues the same job, excluding paused time. If the worker cannot acknowledge within 120 ms it is terminated and only Start is available. A changed board, scope, mode, score or filter invalidates the stack. Check tests/fill.test.mjs for the ordered comparison and tests/words.spec.mjs for the worker control path. No checkpoint persists after closing the pane. Review the prior-stage limitations below before claiming a gate. Do not push.

## Historical Stage 7 handoff

Export → PDF renders a selected document in a worker with vector grid lines and subset Noto Sans. Use the generic cover and checklist. The NYT controls stay disabled because both official URLs were inaccessible. All category-specific requirements are unknown. Set CROSSWEB_PROOF=1 when running npm test, then run python tests/inspect_pdf.py with PyMuPDF to check the six private/pdf samples. Tested page bounds, missing glyph, fixed-size overflow, accent extraction and absence of fixture identity and answer markers. Open P7 checks include exact style ranges within a word, approved raster comparisons, collision proof, on-paper size, publisher mappings, ZIP, page ranges, per-project presets and Preview on Mac. Next M8, cache the production shell and run integration.

## Historical Stage 6 handoff

Clues → Write clues edits the current record and linked IDs. Save before navigating. Select a range for bold or italic. Plain text edits reset ranges. Use the clue bank for local JSON import/export. Paste table rows as 1A, Tab, clue. Unmatched rows block application. Bulk edits archive prior records. Check puzzle groups warnings by type. Private notes and exceptions stay in the native file. Cell style adds ink, number color and outline. Open K6 checks include full rich text, preset inheritance, grouping by severity, word-list warnings, and style proof on a real printer. Next P7, use deterministic PDF rendering and check anonymous and blank outputs by extraction.

## Historical Stage 5 handoff

Words → Theme entries places ordered phrases in the selected direction. Enter the optional half-turn partner on the same row of the tray. Use H[EA]RT for a four-cell theme. Focus an arrangement to preview, activate it to write and lock. Tray metadata is local to a project ID. Words → Entry list provides statistics. Fill settings store a named configuration locally. Scores by length accepts 3=70,4=80. Excluded and required tags are hard filters. Advanced library-wide testing, automatic token discovery, seeded continuous search and the full two-corner comparison remain open. Next K6, implement linked clues, proof and styles, with split and undo tests.

## Historical Stage 4 handoff

Words → Fill grid, select Allow repeats, then Start on a blank 3×3. Focus a solution for preview and Enter to commit. Fill selection releases eligible selected cells. Find fits → Fill grid tests an explicit chain from a candidate. Search is scoped to enabled lists and filters. Worker jobs have revision and job checks and Stop terminates the worker. Tests compare 3×3 solutions with exhaustive enumeration. Open A4 checks include saved decision point resume, continuous background analysis and evidence for forced entries. Next Q5, theme arrangements and inventory with a 21×21 fixture.

## Historical Stage 3 handoff

Words → Word lists manages IndexedDB data separate from the puzzle. Original sample only, six words. First enabled source wins after personal overrides and bans. Plain lines use 50 by default. Semicolon, comma or tab fields use word, score (0–100), tags. Preview shows up to 30 rejected row numbers. Multiline quoted CSV and arbitrary score scaling remain open. Search words accepts ?, *, [ABC], [!ABC], filters and anagrams. Find fits previews on focus, Enter commits and Escape discards. The first 200 quick fits per length are considered for alternative sorting. Independent search pages 50 rows. Full-scale profiling remains open. Next A4, use the same search.worker.ts and fill.ts for small brute-force comparisons, scoped preview, Stop and stale result tests.

## Historical Stage 2 handoff

Open .puz and .ccxml via File or drop. Use Export for conversion. File → Download original retrieves the unchanged source. See docs/formats.md. Gate 2 browser tests pass on three engines. Remaining check F2 needs independent Compiler exports and the application for comparison. Next W3, implement list parsing, worker index and Words pane. Verify CAT, CAR, CAN, CAP and cancellation. Keep index data outside the project. Run README checks at integration.

## Historical Stage 1 handoff

Read AGENTS.md and CROSSWORD-PLAN.md first. See README for commands and controls. The Stage 0 transition record is below. G1 through P1 now run. No Stage 2 adapter work has started.

## Reproduce the tested gate

On 2026-12-16 in Windows with Node 22.12.0, npm ci, typecheck, catalog lint, 10 unit tests, production build and 36 Playwright checks passed. Run `npm run test:e2e -- --workers=3` and `npm test`. No Mac or external compatibility inference.

1. In a blank 15 × 15 grid, select row 2 column 1, type CATALOGUESEARCH and lock the entry. Click row 1 column 2, press Space and type BRBERSHOPMUSIC. The locked A is skipped. Lock Down.
2. Select row 4 column 1 and switch to Across. Enter a clue with punctuation. Download the project. At row 15 column 14 press Period. The mirrored block conflicts with row 1 column 2. Go to that cell and compare a second download with the first. All fields must match.
3. Add a block at row 1 column 1. The row 4 clue changes number and retains its ID. Add a block in row 4 column 7, confirm the split and inspect Previous clues. Undo, wait for the local save, reload and compare to the pre-split download. Open it in a fresh profile and compare again.
4. tests/gate.spec.mjs also aborts an IndexedDB write with a simulated quota error and races a stale second tab against newer saves. Both retain downloadable edits. It tests a synthetic schema upgrade with a backup.

## Next unpassed checks

- E1 on Mac Safari and Chrome. Repeat the sequence with VoiceOver, native shortcuts, zoom, trackpad, clipboard and file downloads. Verify the Stage 1 interaction table and printed blank and solution grids. Use fixtures/grids.mjs styles and rebus setups. Limit changes to main, CSS, text and browser tests unless a failing invariant requires model work.
- G1, L1 and D1 manual sweep. Use rectangle, locked and split. Try all anchors, each symmetry, changing both boundaries at a lock, each transformation of an irregular selection and undo. Inspect counts and contrast on dark and light author shading. Repeat P1 with real quota pressure. No known failing automated test remains.
- T0 needs a qualified reviewer and the actual Issue 9 dictionary. R0 needs permitted independent PUZ and Compiler XML files and reference screenshots. Save rights and semantic expectations separately in private/. When assigned Stage 2, start F2 with a bounded temporary reader and fixture tests. Test shared starts and malformed input before connecting Open. Preserve the current editor and history on failure. Run the full Gate 1 suite after integration.

## Data boundaries and limitations

- src/model.ts owns immutable snapshots, span mapping and lock checks. Send edits through edit. Coordinates are zero-based internally. Runs of two are entries with warnings. Singletons are flagged. A locked span must stay at its coordinates. Region moves use explicit mapping. Copy transfers cells and style, excluding lock sources and clue records. Retrieving an archived clue copies text, references and marks to the active record for review. It leaves the old record available.
- src/native.ts accepts strict version 1 JSON, 1–51 rows and columns, up to 8 MiB. These are implementation bounds. There is no earlier released portable schema. The database backup migration covers a prototype row. src/storage.ts queues saves with revision checks and eight checkpoints. src/workspace.ts holds up to 100 undo snapshots in memory. Reopening a project starts a new undo history. Local data is scoped to one origin. Avoid large collections until the cost of reading recent rows with history is measured.
- src/main.tsx owns UI and keyboard events. View → Keyboard shortcuts remaps block, change direction and next entry. The Compiler preset uses Space and Tab per [Compiler Help, Keyboard control and shortcuts](https://cdn.crossword-compiler.com/cc/help/Crossword%20Compiler%20Help.pdf), changes direction on Right and Down, and assigns Period to next entry. It is a subset. The Words list shows grid entries. Candidate commands, search progress and Stop require stages 3–4. Advanced style and clue controls belong to Stage 6. Browser printing is preliminary. PDF output and offline shell caching remain later work.

## Stage 0 handoff at the transition (historical)

Read both root specifications and docs/coverage.md. Run npm ci, npx playwright install, npm run lint, npm test, npm run build and npm run test:e2e with Node 22.14 or later. Use npm run dev for the editor. The blank shell is in src/main.tsx. Next unpassed test G1 uses fixtures/expected.json. Implement src/model.ts and tests to scan CAT / ARE / TEN and compare the six ordered spans before enabling edits in main. Continue through L1, C1, E1, D1 and P1. Keep storage separate. No file format or PDF library selected. External and Mac checks remain open.
Stage 0 clean npm ci, lint, unit, typecheck, build and three engine smoke passed. Windows Chromium probe (node tests/probes.mjs) measured 100 CSS pixels for five styled print lines, 38196 PDF bytes and 98.5 ms for 400000 generated six-character keys in a cold worker (103 positional buckets). No PDF extraction or embedded-font validation. Independent decoding awaits files.
