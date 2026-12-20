# American crossword construction app · Implementation plan

## Stage 0 — Create AGENTS.md first

Place the supplied AGENTS.md at the repository root before you write application code. Merge it with any existing instructions. Put this plan beside it. If Claude Code needs a separate entry point, put a reference to AGENTS.md in CLAUDE.md. Maintain one set of rules.

**First assignment.** Read both files. Create the coverage matrix, sample puzzles, text catalog, test commands and a blank editor shell. Then deliver stage 1. Leave a working editor at each milestone. Record the next unpassed test in the handoff.

### Scope and evidence

Target functional parity with the American blocked-grid construction workflows of Crossword Compiler, including its professional fill tools. Use the reference links at the end. Include custom sizes, themed and themeless puzzles, rebuses, circled or shaded squares, unusual numbering and exceptions to normal construction rules. Support local solving and owner-controlled, revocable links to snapshots of online puzzles. Keep author projects private. Omit unrelated puzzle families, public puzzle discovery and collaborative editing.

Create a short table in docs/coverage.md. Give each behavior an ID, reference workflow, stage, owning module, fixture, acceptance test and status. Use separate states for implemented, tested in the browser and verified with another program. Audit the manual and a real constructor workflow for missing features before declaring parity. Record gaps, including proprietary formats such as CCW or compiled word lists. Target .puz and .ccxml first. Different filling algorithms can give equally useful results.

Start with original or permitted fixtures. Include a tiny hand-checkable grid, 15×15 themed and themeless puzzles, a 21×21 Sunday, a rectangular grid, a partial grid with locks, a rebus, a split clue, a grid with several styles and one impossible corner. Collect independently produced files from Crossword Compiler and Across Lite or another PUZ reader. Save expected cells, clue order, metadata and screenshots separately from the app's own output. Keep unpublished puzzles and personal data out of version control.

**Early risk checks.** Before committing to libraries, test decoding one independent file of each type, measuring wrapped and styled clue text in a PDF, and indexing a large scored list in a worker. Keep these experiments small. Record any missing real-world files or unsupported browser behavior.

### Text standard

Use [ASD-STE100 Issue 9](https://www.asd-ste100.org/assets/files/ASD-STE100_ISSUE9.pdf) as the baseline. Apply its writing rules and dictionary to every software-authored string. The working names in this plan describe behavior. They are not approved interface copy.

- Start with an empty copy catalog. Add a string only if removing it makes the action, consequence or state unclear. Use a noun for an object, a short verb phrase for an action and one instruction per sentence. Put a specific recovery action beside the error.
- Record each term, meaning, part of speech, allowed forms and applicable technical category. Review crossword terms such as rebus, Across and Down. Do not use a technical glossary to bypass ordinary vocabulary rules.
- Check complete rendered strings, including singular, plural, variable substitutions, screen-reader announcements, PDF captions and error paths. Never display raw exceptions. Check for strings outside the catalog in CI. Require a reviewer to check meaning and grammar against the standard and record the issue, date and reviewed string revision. Invalidate approval after edits.
- Preserve user content, punctuation and formatting. Separate fixed publisher wording from app prose and document any mandatory external wording. Never rewrite a clue to comply with the interface standard.

**Gate 0.** A fresh checkout builds and runs tests. Each requirement has a test or a named manual check. Fixtures have provenance. Unknowns remain explicit.

## Stage 1 — Make the editor dependable

### Workspace

Open the last project or a new 15×15 grid. Put New, Open, Save a copy and Export in the file menu. Offer 15×15, 21×21, custom dimensions and saved patterns. Keep recent projects and recovery in the file menu. Show the puzzle name and local save state.

| Area | Default contents | Interaction |
|---|---|---|
| Top row | File, Edit, Grid, Words, Clues, View, Export | Show shortcuts beside commands. Give frequent actions one-click access. |
| Main area | Large square cells, real numbers and letters, visible cursor | Fit the available height. Zoom or pan without moving the active cell off screen. |
| Resizable side pane | Current entry number, direction, pattern, length and clue, then words or clues | Preserve scroll and filters when switching. Allow a second pane on wide screens. |
| Status line | Entry count, block count, open cells, check results, search state | Select a count to inspect or locate problems. Show Stop during search. |

Keep the grid fixed while candidate counts or messages change. On narrow windows allow the pane to collapse or dock below. Provide separate editing, blank puzzle and solution views. Exclude the cursor, locks, warnings and previews from print. Make selection visible over author shading with an outline. Distinguish focus, direction and lock state without relying on hue.

### Interaction contract

| Input in the grid | Result |
|---|---|
| Click a white square, click again | Select it, then switch direction. Use the only entry if there is one. |
| Command or Ctrl with click or drag | Toggle a cell or add a rectangle. Hold Shift with Command or Ctrl and click to add an entry in the active direction. |
| Shift+Space | Select the current entry. Use Shift+Enter if Space moves to the next entry. |
| Letter, Backspace, Delete | Write and advance, erase and move back, or clear in place. Skip locked cells on advance. Never skip a conflicting pasted character. |
| Arrows, Space, Tab or Shift+Tab | Move by square, switch direction, or move to the next or previous entry. Visit all Across entries in grid order, then all Down entries. Wrap in both directions. Provide a way out of grid navigation with Escape. |
| Period or drag with block tool | Toggle a block or paint one state per stroke. Preview all symmetry partners. |
| Enter, Escape in candidate list | Commit the preview or discard it. Restore the grid cursor. |
| Command+Z, Command+Shift+Z | Undo or redo the last transaction. Respect native editing inside text fields. |
| Context menu or keyboard menu | Find fits, edit clue, lock cell or entry, set rebus, change style, clear selection. |

Test Mac shortcuts in Safari and Chrome. Allow remapping and a Compiler-style preset after checking actual bindings. Provide keyboard access to all panes. Announce position, direction, content, clue number and lock state on navigation. Avoid announcing every search update.

### Model and edits

Use strict TypeScript. Start with a grid of focusable DOM cells with one tab stop and CSS styling. Keep model, UI, search worker, storage, format readers and PDF generation separate. Avoid a generic rendering framework.

- **Project.** Versioned JSON with dimensions, row-major cells, metadata, puzzle notes, entry records, references, styles, construction settings and locks. Store a rebus as one cell with a full token and optional display value. Keep the original display spelling separately from the normalized search key. Store private contact profiles and word lists separately.
- **Derived grid.** Scan in reading order. Number each starting cell once even if both directions start there. Derive maximal runs, crossing offsets, lengths and connectivity. Flag invalid short runs and isolated cells during construction. Keep display-number overrides separate. Support 180° symmetry by default, none, horizontal or vertical reflection, and square-only diagonal and quarter-turn options. Symmetry applies to block edits by default.
- **Clue identity.** Give records stable IDs. Match by direction and exact ordered cell span after an edit, using explicit mappings for moves or resizes. Keep clues through renumbering. Flag changed answers for review. On a split, merge or ambiguous match, put previous text, answer, formatting and references in a recoverable list. Never guess by number. Undo restores the exact records.
- **Locks.** Locking a cell freezes its block or open state and token, including a blank. Locking an entry freezes its span, boundaries and tokens. Store each source of protection so unlocking Across cannot remove a Down lock. A separate pattern lock freezes the block layout while letters remain editable. Allow clue and style edits under content locks. Reject the whole transaction if symmetry, paste, resize, clearing or fill would break a lock. Show the first conflict and offer navigation to it.
- **Tools.** Select cells, rectangles, entries or connected areas. Cut, copy, paste text or grid regions, move, rotate, reflect, resize with anchor, insert or remove rows and columns, clear letters or formatting independently, and save a blank pattern. Preview destructive changes with counts. A paste, drag, mirrored edit or applied fill is one undo step.
- **Recovery.** Save each committed revision to IndexedDB through an ordered queue. Retain rolling checkpoints, named copies and a portable JSON download. Include schema migrations and backup before migration. Detect competing tabs by revision. On quota failure keep the unsaved state visible and offer a download. Never imply a browser save is an external backup.

**Gate 1.** Build a grid with two crossing locked answers. Attempt a mirrored block edit that hits a lock. Confirm zero changes. Renumber, split, undo and reload. Verify clue IDs and locks. Open the portable file in a fresh browser profile and compare content. Simulate a failed save and two tabs.

## Stage 2 — Bring existing puzzles across

Support file picker and drag-and-drop. Parse into a temporary project. Show a compact import summary only when needed. Open successful imports as new projects. Retain the source locally for recovery. A failed import leaves the current document and undo history intact.

| Format | Reader and writer requirements | Failure cases |
|---|---|---|
| PUZ | Validate header, bounds, checksums, version and encoding. Separate solution from player state. Read clues in numbered order with Across first at shared starts. Handle notes, copyright, GEXT circles, GRBS and RTBL rebuses and RUSR player rebuses. Recompute checksums on write. | Flag corruption, scrambled solutions, unsupported variants, incomplete grids and unrepresentable characters. Keep player data out of a new publication export by default. |
| CCXML | Parse namespace-aware XML, coordinates, dimensions, cells, solutions, word IDs, clue groups, linked words, rich text, numbering, metadata and supported styles. Resolve references before deriving ordinary slots. Write escaped XML. | Detect missing solutions, dangling IDs, unsupported layouts, extension elements and unsafe markup. Block DTDs and external entities. |
| Native project | Round-trip every construction feature, including unresolved clues and style overrides. | Reject unsupported future versions without overwriting or downgrading them. |

Limit file sizes, dimensions and nesting. Preserve unknown fields only when safe and still associated with the same content. Before export, list each unsupported feature with affected counts and locations. Offer a native copy or an explicit conversion. Never silently flatten a rebus, truncate a clue or discard locks. Provide basic plain clue editing here for the first round trip.

**Gate 2.** Import independent files, change one clue and one cell, export, then open in another reader. Compare the expected semantic fields. Test shared starts, punctuation, Unicode, circles, multiple rebuses, unknown data, broken checksums, missing solution and malformed XML. Publish a field-level compatibility table.

## Stage 3 — Make finding a word immediate

Support multiple local lists with enable, priority, duplicate resolution, source, import or export, merge, filter, add, edit, delete, rescore and undo. Read plain text, WORD;SCORE, CSV and TSV with preview, encoding selection, column mapping and a rejected-row report. Preserve original spelling, punctuation, tags and per-source scores. Use a configurable common score scale. Default to the highest-priority enabled source for duplicate keys, with personal overrides first and an explicit ban overriding all sources. Show the effective score and its source. Supply a redistributable starter list with provenance or clearly identify a sample-only list.

1. **Pattern search.** Search independently of the grid. Support exact text, ? for one letter, * for zero or more, letter sets, exclusions, length range, contains, prefix, suffix, anagrams and score filters. Document syntax in a compact reference. Validate patterns and bound expensive searches.
2. **Quick fit.** Use the active direction and fixed letters. Switch among lists or combine them. Show score, word, source and crossing counts. Toggle between all matching words and words with support at every immediate crossing. Sort by score, crossing flexibility or alphabet. Preview the selected word in place. Permit editing its score or adding an existing grid entry to a list without leaving the pane.
3. **Variable length.** Offer shorter fits as an explicit mode. Preview the terminating block, its symmetry partners and affected clues. Use the same transaction checks as manual edits.
4. **Replacement.** Default to preserving all written letters. An explicit replace action releases only selected, unlocked content. Show affected crossing entries before accepting. Keep list edits independent from puzzle history.

Index normalized keys by length and position in a worker. Start with typed arrays or ordinary postings. Measure before adding bitsets. Cache by list revision. Render only visible results for large lists.

**Gate 3.** With CAT, CAR, CAN and CAP, C?T returns CAT and CA* returns all four. Ban CAR, rescore CAN, switch lists and reload. Check order and provenance. Preview and cancel with no changes to the puzzle, history or saved revision.

## Stage 4 — Share one solver across automatic and guided fill

Build this first on a tiny puzzle where every solution can be enumerated. Do not build separate rule systems for manual and automatic search.

### Solver contract

Input is an immutable snapshot of the grid, editable cells, selected slots, fixed tokens, enabled lists and their revisions, constraint settings, seed, budget and job ID. Return progress, candidate evidence, proposed cell changes and final status. Attach the input revision and scope to every result. Discard obsolete results after edits, undo, list changes or cancellation. Revalidate a proposed patch before commit.

1. Build candidate sets for each slot. Keep all existing letters by default. Accept fixed theme answers absent from the word list. Reserve completed answers against duplicates. Flag any pre-existing rule conflict and allow a deliberate exception.
2. Intersect candidate sets at shared cells. Remove words that have no matching crossing token. Propagate until stable. Record the first empty set and the decisions that led to it.
3. Select the smallest remaining set, then the most constrained neighborhood. Allow the cursor to choose the first slot. Try high scores and flexible crossings first. Use a stable tie break or an explicit seed.
4. Backtrack with reversible changes. Yield regularly to process Stop. Use a hard worker restart if necessary. Keep the editor usable. A stopped search can keep its previews but cannot write into the puzzle.
5. Validate each complete result against the original constraints independently. Keep the best distinct alternatives. Show the weakest entries and score distribution alongside the total. Never claim an optimum without proof.

| Mode | Constructor action | Expected behavior |
|---|---|---|
| Guided fill | Select a suggested entry or redirect to any slot | Show matches immediately. Analyze visible choices first, deepen in the background and identify forced entries and dead ends. Preview the chain. Commit one word or the explicit chain. Step back and choose again. |
| Automatic fill | Start at the cursor or let the engine choose | Fill the entire grid, selected area or remaining blanks. Show progress, stop, resume from a saved decision point or restart, compare alternatives and apply one. |
| Refill | Select a problematic corner or entry | Release only eligible cells inside the scope. Keep outside letters fixed. Check boundary crossing support. Show a before-and-after comparison. |
| Background analysis | Type or alter a block | Debounce checks. Show which slots have no candidates. Allow a click to locate the problem. Yield to direct searches. |

Distinguish a pattern match, immediate crossing support, a verified completion, proven impossibility and an unfinished check. A timeout means unknown. If only a region was checked, identify that region. A word forced by propagation is safe to describe as forced under the current choices. One sampled completion does not prove a word is forced. Hide impossible options only when requested. Offer an explanation for exclusions.

**Gate 4.** Use a 3×3 fixture with Across CAT / ARE / TEN and Down CAT / ARE / TEN. With only these three words and repeats allowed, verify the solution. With repeats forbidden, verify failure. Add a second fixture with multiple solutions and a candidate that passes direct crossings but fails deeper search. Compare all results with brute force. Test a timeout, cancellation, late messages, a changed score during search and a region crossing a locked entry. Verify undo after each mode.

## Stage 5 — Give the constructor control over fill quality

- Save named fill configurations. Support minimum scores by length, list inclusion, tag limits, required or prohibited answers, exclusions from prior puzzles or a clue database, duplicate controls, shared substring threshold, exceptions for themes and optional variety by seed. Distinguish hard constraints from ranking preferences. Never lower a threshold automatically.
- Run continuous search for several different high-scoring fills. Prioritize avoiding weak answers before maximizing the average by default. Let the constructor reject a word, pin a choice, compare changed entries and run again. Show any applied exceptions.
- Add a theme tray with original phrase, grid spelling, cell count, orientation, desired order, optional symmetric partner, required position and placement lock. Fit theme entries into the current pattern or a local library of patterns. Filter by dimensions, word count, block count and length distribution. Preview arrangements, test fill around them and return to the same arrangement list if a fill fails.
- Add rebus-aware candidate generation. Expand fixed rebus tokens during lookup and compare full tokens at crossings. Allow a specified set of rebus tokens, counts and placement rules for automatic placement. Add explicit letter substitution rules with separate answer and grid forms. Disable unsupported combinations with a reason.
- Show a sortable entry inventory with length, clue status, score, list, repeated fragments and theme flags. Show length distribution, three-letter count, letters used or missing, block percentage and checked squares. Select a row to move to the grid.

**Gate 5.** Place an ordered theme set with mirrored partners on a 21×21 pattern, lock it, fill two corners and compare three alternatives. Confirm that the opposite corner and theme answers do not change. Test a four-cell HEART entered as H / EA / R / T and confirm that its crossing uses EA as one token. Verify that each saved configuration reproduces its constraints after reload.

## Stage 6 — Finish clue writing, styling and review

**Clues.** Keep Across and Down lists synchronized with grid selection. Provide inline editing, a full list view, previous or next, next missing, search and replace with preview, sorting, filters, alternate drafts, private notes, review flags and optional answer display. Support multi-entry clues and cross-references by ID. Render their current numbers at display and export time. Flag unresolved references and literal references that may be stale. Keep a local searchable clue bank with source, answer, date and usage history. Allow import and export of clue tables and a paste preview keyed by direction and number. Never overwrite unmatched clues.

**Style.** Use plain text with a small set of marked ranges for bold, italic, underline, highlight, color, superscript and subscript. Apply styles to part of a clue, a whole clue or a group. Provide circles, shading, letter and number colors, font settings, custom labels, outlines, edge thickness, block color, grid border, line weights and number placement. Support multi-select, copy style, reset and named presets. Resolve defaults, puzzle style and local overrides in that order. Keep private review highlighting separate from printable marks. Avoid raw HTML.

**Check.** Run inexpensive checks as edits occur. Group by severity and let the constructor jump to the affected cell or clue. Include short entries, unchecked squares, isolated areas, disconnected white cells, symmetry mismatches, blank squares, missing clues, duplicate answers, changed answers, unresolved links, repeated fragments, words absent from lists and potential answer text in clues. Make editorial judgments warnings. Allow individual exceptions with a reason. A work in progress can always be saved.

**Gate 6.** Link two entries, style one phrase and apply private highlighting to another. Add a block that renumbers both entries. Verify updated links, preserved formatting and clean print preview. Split one entry and recover its old clue. Verify that a bulk paste or replace is reversible in one step.

## Stage 7 — Print and prepare submissions

### One layout engine

Use a deterministic page layout function fed by the puzzle snapshot, output profile, fonts and selected metadata. Measure text with the same embedded fonts used for output. Produce vector grid lines and selectable text. Display the generated PDF itself for preview. Keep PDF work off the typing path. Reuse the last settings and permit per-puzzle overrides.

| Setting group | Required controls |
|---|---|
| Contents | Blank puzzle, filled solution, numbered or unnumbered grid, clues, clues with answers, answer list, title, byline, copyright, notes, cover sheet, page order, separate files or combined PDF |
| Page | Letter, A4, custom dimensions, orientation, margins, page numbers, headers, footers, page breaks, grid alignment, exact cell size or fit, grid and clues together or separate |
| Grid | Letter and number fonts, size, offsets, inset, block density, line and border weights, grayscale or color, circles, shading, rebus treatment, display overrides |
| Clues | Across and Down order, columns, gutter, hanging indents, answer position, spacing, numbering, visible marks, font settings, minimum type size, section headings |
| Output | Named presets, duplicate or reset, filename pattern, page range, actual-size preview, page thumbnails, overflow and missing-glyph report |

Wrap long clues, keep numbers with text and headings with the first clue. Move content to another page before shrinking below the minimum. Surface a blocking error if fixed limits prevent a fit. In blank puzzle mode exclude solution data from all PDF layers, annotations and metadata. Exclude private notes, contact data and hidden answers by default.

### Publisher profiles

Build a generic submission profile and an editable New York Times profile as the first publisher example. Do not hard-code one publication's preferences into the puzzle model. A profile is a small versioned data record. Include its source URL, effective or checked date, verification status, puzzle categories, file types, naming rules, metadata requirements, construction limits, allowed exceptions, layout settings and destinations for each field.

1. Verify the current official guidelines and portal before activating a named profile. Record the exact requirements for each puzzle category. Where a rule is unavailable, mark it unknown and allow a custom export. Never certify the result against unverified rules.
2. Support title or working title, constructor and coauthor names, byline, email, postal address, phone, copyright, category, dimensions, theme description, special solving instructions, editor comments, prior publication and any publisher-specific fields. These are supported fields. Each profile determines which are required, optional or excluded. Require manual input for declarations.
3. Map each field to the PDF, metadata in a puzzle file, a separate document, a portal-only copy field or private storage. Support anonymous review. Show exactly which personal details will be included in each file. Allow reuse of a local contact profile by explicit choice.
4. Check grid rules, completeness, metadata, unsupported styles, rebus representation, file limits, filename and pagination. Show errors, warnings and unchecked rules separately. Link each problem to the editor. Block a verified-ready status when required checks fail. Keep ordinary draft export available.
5. Generate only requested files, with an optional local ZIP and a separate copyable portal checklist. Do not include the checklist in the submission unless required. Never submit automatically.

**Gate 7.** Generate Letter and A4 solving copies, a solution, a clue-and-answer manuscript and an anonymous submission. Use a 21×21 with a long clue, apostrophes, accents, circles and a rebus. Compare rasterized pages against approved samples, extract text for order and omissions, check geometry for overlap and inspect for leaked answers or identity. Open in macOS Preview and print at actual size. Test a missing field, outdated profile and unsupported glyph.

## Stage 8 — Release checks and agent handoff

Use unit tests for invariants, randomized edit and undo sequences, fixture-based format tests, exhaustive small solver comparisons, browser tests for keyboard tasks and visual comparisons for PDFs. Run Chromium, Firefox and WebKit in CI. Manually check current Safari and Chrome on a Mac with VoiceOver, browser zoom, trackpad, file downloads, keyboard navigation and offline recovery. Cache the app shell for offline reopening. Apply updates without losing open edits.

**Proposed targets.** Record hardware, browser, list size, fixture, seed, cold and warm timings, peak memory and search budget. On a representative Mac with a 400,000-entry scored list, aim for p95 key-to-paint below 50 ms, warm first-page matches below 100 ms and Stop acknowledgment below 150 ms. Measure indexing separately. Track time to first valid fill, weakest score, completion rate and distinct alternatives for fixed 1, 10 and 60 second budgets. Do not promise a completion time for arbitrary grids.

| Milestone | Demonstration required |
|---|---|
| Editing and migration, stages 0–2 | Import an existing puzzle, adjust a corner, retain its clues, recover after reload and reopen an export externally. |
| Construction, stages 3–5 | Place a theme, compare crossing options, redirect a manual fill, reject a weak entry, refill a region and restore it with undo. |
| Publication, stages 6–7 | Finish and review clues, adjust print settings, resolve submission checks and generate the intended files without private data leaks. |
| Release, stage 8 | Repeat the workflow on a Mac. Publish the compatibility matrix, benchmark results, text review record and known limitations. |

### Assignment boundaries

One agent owns model changes and transaction invariants. After stage 1, file adapters and list indexing can proceed independently against shared fixtures. Start the solver after list normalization is stable. Clue editing can proceed once entry identity is stable. Prototype PDF layout against fixtures early, then integrate after style and metadata contracts settle. Keep one integrator responsible for the full constructor workflow. Do not create separate services or packages simply to divide work.

For each handoff give the next agent the stage, relevant coverage IDs, fixture, expected user action, allowed module changes and passing test. Include the exact reproduction steps for any failure. If a real program or device was unavailable, leave that verification open.

### Reference material

- [Crossword Compiler manual](https://cdn.crossword-compiler.com/cc/help/Crossword%20Compiler%20Help.pdf), [AutoFind](https://crossword-compiler.com/en/help/html/autoFind.htm), [Professional Grid Filler](https://crossword-compiler.com/ProFill.html) and [Grid Insight](https://ftp.crossword-compiler.com/en/help/html/gridInsight.htm) describe the target workflows.
- [Compiler XML](https://crossword-compiler.com/en/help/html/XML.htm) and [Save As](https://www.crossword-compiler.com/en/help/html/saveas.htm) describe XML variants. Confirm mappings against actual exports.
- [PUZ format notes](https://github.com/alexdej/puzpy/blob/master/FileFormat.md) and [puzpy](https://github.com/alexdej/puzpy) provide independent implementation references.
- [ASD-STE100](https://asd-ste100.org/about_STE.html) and the Issue 9 document linked in stage 0 govern software language.
- [NYT guidelines](https://www.nytimes.com/article/submit-crossword-puzzles-the-new-york-times.html) and [submission portal](https://www.nytimes.com/puzzles/submissions/crossword) are verification targets. The portal could not be verified when this plan was prepared.
