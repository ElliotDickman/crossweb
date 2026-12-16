# Crossweb

A local American crossword editor for construction and native project files.

## Run

Use Node 22.14 or later. Run `npm ci` and `npm run dev`. Open the local address Vite prints. Keep the same address and browser profile to access saved projects.

- Click a square to select it. Click it again or press Space to change direction. Type letters, use Tab and Shift+Tab for entries, and press Escape to reach File. F6 focuses the side pane. Use Shift+F10 for cell tools.
- On a phone, tap an open square to type. Tap the active square again or tap Across or Down to change direction. Tap Done to close the keyboard. Tap Keyboard to resume.
- Pinch the grid or tap + and − to zoom. Drag with one finger to pan when Block tool is off. Tap Fit to restore the grid size.
- Use Period for a symmetric block or turn on Block tool and drag. Shift+arrows or drag selects a rectangle. Edit contains other selection and region commands. Copy and Paste preserve grid cells and style within the editor. Copy text gives a plain representation. A dot is a blank and a hash is a block in copied text. Paste text into open squares, using one line along the entry or multiple lines by row.
- Use Grid to lock a cell, the current entry or the layout. Multiple lock sources can protect one cell. Use Clues to edit the active clue or retrieve text from a previous span.
- File → Save a copy creates a named local project. File → Download project saves portable JSON with the `.crossweb` extension. Use File → Open to load it into a separate project. Browser storage can be cleared. Keep a downloaded copy outside the browser.

## Optional email account

Use File → Account → Create account to register with a name, email address and password. Return to Account to sign in, see the current email address or sign out. Puzzles stay local.

Set `VITE_NEON_AUTH_URL` to the branch's public Auth Base URL and restart Vite or rebuild. Without it the Account command is hidden. After the Neon CLI pulls settings, add `VITE_NEON_AUTH_URL=${NEON_AUTH_BASE_URL}` to the ignored `.env.local`. Register the deployed application origin in Neon's trusted domains. Keep all database credentials out of browser variables.

The account dialog loads `@neon/auth` on demand. The Neon CLI reads `neon.ts` via `@neon/config` (both packages Apache-2.0). Better Auth declarations require `@types/node` (MIT). The optional server-only Bun SQLite type is marked unavailable to the browser.

## Check

Run `npx playwright install` once, then `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:e2e` and `npm run build`. CI runs the browser workflow in Chromium, WebKit and Firefox. Build includes typecheck. The optional `node tests/probes.mjs` runs isolated Chromium experiments.

## Handoff and dependencies

Read AGENTS.md and CROSSWORD-PLAN.md, then docs/handoff.md and docs/coverage.md. React and React DOM (MIT) render the editor. Vite (MIT) serves and bundles it. TypeScript (Apache-2.0) checks types and catalog syntax with React declarations (MIT). Playwright Test (Apache-2.0) drives browsers. Node runs unit tests. See package-lock.json for resolved versions.

## Construction and publication

- Use File → Open or drop a native, PUZ or CCXML file. See [format evidence](docs/formats.md) before relying on a conversion.
- Words → Word lists starts with six original sample entries. Import your own list locally. Search with C?T, CA*, [ABC] or [!ABC]. Use Find fits for the selected slot. Focus a choice to preview. Press Enter to apply, or Escape to cancel. Fill grid and Fill selection run in the same worker. Fill selection can replace unlocked letters. Stop pauses at a decision point when possible. Resume continues in the same pane. If the worker had to terminate, Start begins a new search.
- Words → Theme entries uses brackets for a rebus such as H[EA]RT. Add ordered phrases and optional half-turn partners. Activate an arrangement to place and lock it.
- Clues → Write clues provides linked IDs, bold and italic ranges, bulk editing and a local clue bank. Save your draft before navigating. Use Check puzzle for grouped warnings.
- Export → PDF produces a selected document and a separate optional checklist. Choose Preview PDF before downloading. Set cell size to zero for automatic fitting. Anonymous mode excludes author and contact fields. Check author-supplied titles, clues, comments, filenames and instructions for identifying information yourself. No submissions are sent.

The PDF worker uses pdf-lib and @pdf-lib/fontkit (MIT) to measure, draw and embed selectable text. @fontsource/noto-sans supplies four Latin WOFF faces (SIL Open Font License 1.1, see public/fonts/OFL.txt). Unsupported glyphs block output. The [NYT guidelines](https://www.nytimes.com/article/submit-crossword-puzzles-the-new-york-times.html) and [portal](https://www.nytimes.com/puzzles/submissions/crossword) could not be verified on 2026-12-16. The named profile is disabled.

## Offline checks

The production build generates a versioned service worker. Serve dist at the origin root over HTTPS or localhost. After the first successful load, the shell, worker code and PDF fonts are available offline. Browser storage is still subject to eviction. A new worker waits for prior tabs to close before replacing the cached shell. The development server does not register it.

See [release evidence](docs/release.md), [coverage](docs/coverage.md) and [known limitations](docs/handoff.md). After building, run `node tests/bench.mjs` for the synthetic timing probe.
