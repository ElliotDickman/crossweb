# Crossweb

A local American crossword editor for construction and native project files.

## Run

Use Node 22.14 or later. Run `npm ci` and `npm run dev`. Open the local address Vite prints. Keep the same address and browser profile to access saved projects.

- Click a square to select it. Click it again or press Space to change direction. Tab moves forward through Across entries, then through Down entries, then back to the first Across entry. Shift+Tab moves backward through the same sequence. Press Escape to reach File. Use Shift+F10 for cell tools.
- Press F6 to filter Words or Clues. Type text or an entry number and direction (12D or 12 Down). Press Enter to select the first match. Escape returns to the grid and keeps the filter.
- The side pane shows the Across and Down patterns and clues. The underline marks the selected square. Select a pattern to change direction or select either clue to edit it. Drag the divider to resize the pane. The toolbar pane button and View → Side pane toggle it. This browser remembers the width and visibility.
- Select Both in the side pane or View → Words and clues to list each clue under its word. Select a word to go to its first square or a clue to edit it. The filter searches both. Select Both again to restore the separate crossing section. This browser remembers the layout.
- Select text in an inline clue and use Bold (⌘B), Italic (⌘I) or Clear style. With no selection these controls affect the whole clue. Press Enter to save or Escape to cancel. Shift+Enter adds a line break.
- The Words menu can move to the next incomplete entry, isolated blank or grid issue. An isolated blank has no blank neighbor above, below, left or right. Grid issues include short runs, separate areas and clues marked for review. Select a status-line count for details. Fill percentage counts letters and rebuses once per open square.
- Locked letters are bold on a lightly shaded background in the editor. Author shading and selection colors take precedence. Print output excludes lock indicators.
- View → Theme previews Classic, Ink, Paper, Sage, Midnight and Neon. System follows the device appearance, using Classic in light mode and Midnight in dark mode. Select OK to keep a theme in this browser or press Escape to cancel. Themes apply only to the editor display.
- View → All caps displays fill in uppercase by default. Turn it off to see the original spelling. This browser remembers the setting. It affects the editor and solution view. Browser print and every item in Export use uppercase fill. File → Download project preserves original spelling, as do local saves and copied text.
- In the editor on a phone, tap an open square to type. Tap the active square again or tap Across or Down to change direction. Tap Done to close the keyboard. Tap Keyboard to resume.
- Pinch the grid or tap + and − to zoom. Drag with one finger to pan when Block tool is off. Tap Fit to restore the grid size.
- Use Period for a symmetric block or turn on Block tool and drag. Shift+arrows or drag selects a rectangle. Edit contains other selection and region commands. Copy and Paste preserve grid cells and style within the editor. Copy text gives a plain representation. A dot is a blank and a hash is a block in copied text. Paste text into open squares, using one line along the entry or multiple lines by row.
- Use Grid to lock a cell, the current entry or the layout. Multiple lock sources can protect one cell. Use Clues to edit the active clue or retrieve text from a previous span.
- File → Save a copy creates a named local project. File → Download project saves portable JSON with the `.crossweb` extension. Use File → Open to load it into a separate project. Browser storage can be cleared. Keep a downloaded copy outside the browser.

## Solve and share

Select View → Solve to try the current puzzle. Select Editor to return to construction. Click a clue or square to start. Click the active square again or press Space to switch directions. Tab and Shift+Tab move through Across entries and then Down entries. Use Rebus for multiple letters in a cell. For a puzzle with a complete solution, open Check at the top and select Check square, Check word or Check puzzle at any time. Check word checks the current Across or Down entry. Blanks are ignored. A red × marks each incorrect square until you edit it.

On a phone, tap a square or clue to select it. The solver opens with the keypad and current clue below the grid. Tap Keyboard to reopen the keypad. Use 123 for digits and ABC for letters. Tap Done to restore the list. Tap the current clue to switch directions.

To share, finish the grid, save it online and open File → Online puzzles. Expand Share puzzle on the active puzzle, select Create link and then Copy link. Anyone with the link can solve without an account. Sharing includes the grid, clues, title, author and copyright. The server compares only submitted guesses and returns the positions of incorrect squares. Players can infer letters by checking repeated guesses. The public response excludes constructor notes, private clue drafts, displaced clues and the answer key.

Edits to the original stay private until you select Update shared puzzle. This keeps the link and each player's saved letters. Progress starts blank if the grid dimensions change or you create a new link. Stop sharing disables loading and answer checks for that link. Deleting the online original disables it too. Players who already loaded the puzzle can still see their copy. Progress is local to each browser, site address, link and grid size.

## Database migrations

Vercel runs the build command in `vercel.json`. After the app builds successfully, production deployments apply pending SQL files to the database identified by the server-side `DATABASE_URL`. Enable managed Auth on that branch and make sure the build can access `DATABASE_URL` and `VERCEL_ENV`. The database role needs permission to create the Crossweb schema and tables and reference the Auth user table. A migration failure stops the build.

The first run applies `db/puzzles.sql`, including the sharing table, to new or existing installations. The runner takes a transaction-level advisory lock and records each version and checksum in `crossweb.migrations`. Add future changes in sequence as `db/0002_description.sql`, `db/0003_description.sql` and so on. Keep applied files unchanged. Use SQL that can run inside a transaction, without explicit transaction control. Keep migrations compatible with the previous deployment during rollout.

Preview deployments and local builds skip automatic migrations. To migrate a separate development or preview branch manually, set its `DATABASE_URL` in the environment or `.env.local` and run `npm run migrate` with Node 22.14 or later.

## Optional account and online puzzles

Select Save online in the header to review the puzzle and account. Confirm with Save online to start automatic saving. Select Saved online to see your saved puzzles and create a separate copy. The account icon shows your initials when signed in. Both actions are also available under File.

Use File → Account to register with email or sign in. Signing in leaves existing puzzles local. File → Online puzzles → Save online links only the active project to your account. The online copy includes the puzzle, author, notes and clues. Imported source files, local history, lists, clue bank and publication contacts stay on the device. Signing out leaves local copies available in that browser.

Select an online puzzle to open it as a new linked local project. Rename it with File → Project details. Wait for Saved online before switching devices. The active linked project saves after 1.5 seconds of idle time and retries on reconnect. If you switch projects with changes pending, reopen the local project to resume. Save a new online copy to keep conflicting edits, or open the latest online version. Remove deletes only the online copy. Online projects have a 4 MiB limit. Download project still supports the local 8 MiB limit.

### Deployment

Set `VITE_NEON_AUTH_URL` to the branch's public Auth Base URL and restart Vite or rebuild. Without it the Account command is hidden. After the Neon CLI pulls settings, add `VITE_NEON_AUTH_URL=${NEON_AUTH_BASE_URL}` to the ignored `.env.local`. Register the deployed application origin in Neon's trusted domains. Keep all database credentials out of browser variables.

The account dialog loads `@neon/auth` on demand. The Neon CLI reads `neon.ts` via `@neon/config` (both packages Apache-2.0). Better Auth declarations require `@types/node` (MIT). The optional server-only Bun SQLite type is marked unavailable to the browser.

Deploy the repository on Vercel with the Node function in `api/puzzles.ts`. A static copy of dist alone supports local editing. Set server variables `DATABASE_URL` and `NEON_AUTH_BASE_URL` for the same Neon branch. The API uses `NEON_AUTH_JWKS_URL` if present or the branch's standard JWKS endpoint. The server uses `jose` to verify signed tokens and `@neondatabase/serverless` to query Postgres (both MIT). The Vite development server runs the same handler. Use a separate branch for untrusted previews.

For Google, use Neon shared credentials only in development. In Google Cloud create a Web application OAuth client, add the permanent app origin and register the exact Google callback shown in Neon Auth. Configure that client ID and secret in Neon’s Google provider. Set `VITE_GOOGLE_SIGN_IN=true` in Vercel and rebuild once the custom client is ready. Keep the Google secret in Neon. Test the full return to the app on the deployed domain. See [Neon OAuth setup](https://neon.com/docs/auth/guides/setup-oauth).

## Check

Run `npx playwright install` once, then `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:e2e` and `npm run build`. The GitHub Checks workflow is manual. It uses Chromium, WebKit and Firefox. Build includes typecheck. The optional `node tests/probes.mjs` runs isolated Chromium experiments.

## Handoff and dependencies

Read AGENTS.md and CROSSWORD-PLAN.md, then docs/handoff.md and docs/coverage.md. React and React DOM (MIT) render the editor. Vite (MIT) serves and bundles it. TypeScript (Apache-2.0) checks types and catalog syntax with React declarations (MIT). Playwright Test (Apache-2.0) drives browsers. Node runs unit tests. See package-lock.json for resolved versions.

## Construction and publication

- Use File → Open or drop a native, PUZ or CCXML file. See [format evidence](docs/formats.md) before relying on a conversion.
- Words → Word lists starts with six original sample entries. Import your own list locally. Search with C?T, CA*, [ABC] or [!ABC]. Use Find fits for the selected slot. Focus a choice to preview. Press Enter to apply, or Escape to cancel. Fill grid and Fill selection run in the same worker. Fill selection can replace unlocked letters. Stop pauses at a decision point when possible. Resume continues in the same pane. If the worker had to terminate, Start begins a new search.
- Words → Theme entries uses brackets for a rebus such as H[EA]RT. Add ordered phrases and optional half-turn partners. Activate an arrangement to place and lock it.
- Clues → Write clues provides linked IDs, bold and italic ranges, bulk editing and a local clue bank. Save your draft before navigating. Use Check puzzle for grouped warnings.
- Export → PDF produces a selected document and a separate optional checklist. The preview updates automatically. Choose Fit to page for automatic cell sizing. Anonymous mode excludes author and contact fields. Check author-supplied titles, clues, comments, filenames and instructions for identifying information yourself. No submissions are sent.

The PDF worker uses pdf-lib and @pdf-lib/fontkit (MIT) to measure, draw and embed selectable text. @fontsource/noto-sans supplies four Latin WOFF faces (SIL Open Font License 1.1, see public/fonts/OFL.txt). Unsupported glyphs block output. The [NYT guidelines](https://www.nytimes.com/article/submit-crossword-puzzles-the-new-york-times.html) and [portal](https://www.nytimes.com/puzzles/submissions/crossword) could not be verified on 2026-12-16. Choose NYT submission PDF under Contents for the layout from the [2020 sample](https://static01.nyt.com/packages/other/crossword/puzzle-media/shared/Sample-Submission-2020.pdf). This uses the standard PDF Times faces, prints the name, address and email above the filled grid, and starts the clue and answer columns on page two. Review missing details before downloading. The layout does not certify compliance with current rules.

## Offline checks

The production build generates a versioned service worker. Serve dist at the origin root over HTTPS or localhost. After the first successful load, the shell, worker code and PDF fonts are available offline. Browser storage is still subject to eviction. A new worker waits for prior tabs to close before replacing the cached shell. The development server does not register it.

See [release evidence](docs/release.md), [coverage](docs/coverage.md) and [known limitations](docs/handoff.md). After building, run `node tests/bench.mjs` for the synthetic timing probe.
