# American crossword constructor

Read CROSSWORD-PLAN.md before you start. It defines the stages, interaction rules, test cases and release criteria. Keep this file short. Update it when a lasting decision changes. If the repository already has instructions, merge these project rules with them and preserve applicable local instructions.

## Product

Build a browser editor for a constructor who uses a Mac and knows Crossword Compiler. Optimize the time from a grid problem to the next useful edit. The primary workflow is to place theme entries, design blocks, examine crossings, fill by hand or by search, write clues, check the puzzle and export a submission. Support partial puzzles throughout.

## Stage order

0. Establish instructions, fixtures, terminology and a coverage matrix.
1. Build the grid model, editor, locks, undo, local recovery and portable project files.
2. Import and export PUZ and CCXML. Preserve clues and report format losses.
3. Add scored word lists, pattern search and instant slot lookup.
4. Add automatic and guided fill with a shared worker, previews and cancellation.
5. Add advanced fill, theme placement, grid library and analysis.
6. Finish clue editing, clue bank, square and grid styles, and proofing.
7. Generate PDFs and publisher packages. Verify each publisher profile.
8. Run the release matrix on real puzzles and Mac browsers.

Work on the assigned stage. Keep each change small enough to test in isolation. Deliver an end-to-end action before expanding its options. Record incomplete gates. Do not mark a feature complete because a control exists.

## Interface

- Open in the editor. Keep the grid visible, stationary and in focus during construction. Use a compact menu, one tool pane and a status line. Keep advanced settings in their relevant pane or dialog.
- Use system fonts, neutral surfaces, fine separators and one selection color. Reserve author colors for puzzle content. Avoid decorative cards, gradients, motion, oversized controls and permanent instructions.
- Make every action available from the keyboard and a visible menu. Preserve native text editing and browser shortcuts. Restore focus after dialogs and searches. Give every icon a name. Test with VoiceOver.
- Use ASD-STE100 Issue 9 for all software text, including accessible names, errors, help, tooltips, generated document labels and fallback messages. Use the smallest meaningful label. Keep strings in one catalog. Review word senses, parts of speech, technical terms and writing rules before release. A linter alone cannot certify compliance.
- Preserve the author's clues, entries, titles, names, notes and imported content verbatim. Keep user content separate from software text.

## Engineering

- Default to a static, local-first TypeScript app with Vite, React, IndexedDB, a Web Worker and a PDF library. Respect an existing stack if it meets the same requirements. No server is needed for core workflows. Keep lists and contact data on the device. Only sync puzzles after the author opts in. Verify identity and scope every cloud operation to the owner. Check revisions before updates and removal.
- Use plain data and pure functions for puzzle rules. Derive numbering, entries, crossings, scores and warnings. Keep selection, previews and search state outside the saved puzzle. Keep format-specific code at the edges.
- Route edits through the same validated transaction path. Reject the entire edit on a lock conflict. One user action equals one undo step. Preserve displaced clues. Never apply stale search results.
- Prefer direct functions, native controls, CSS and explicit types. Avoid speculative abstractions, global event buses, plug-in systems, generic repositories and duplicate state. Add a dependency only for a concrete need. Record its purpose and license. Profile before optimizing.
- Treat files as untrusted input. Bound parsing, reject unsafe content and render text safely. Keep the original input intact. Never silently drop unsupported content, relax fill constraints or replace the current project on a failed import.
- Do not copy proprietary assets, source, lists or clue databases. Track the source and redistribution rights of bundled data and fonts.

## Completion

Provide npm scripts for dev, typecheck, lint, test, test:e2e and build in stage 0. Run the relevant checks with each change and the full suite at integration. Add a regression test for each bug. Use deterministic seeds and small readable fixtures. Check the keyboard path and failure path. Report changed behavior, checks run, any skipped checks, measured performance where relevant, and remaining limitations. Update the coverage matrix and text review record. Never claim external compatibility from self-generated files alone.
