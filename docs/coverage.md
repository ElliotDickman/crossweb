# Coverage

I means implemented with local checks, B means exercised in a browser, X means verified in another program. A dash means open. Each named manual gate includes every case in the corresponding plan section, including the failure rows.

ID | Reference workflow | Stage | Module | Fixture | Acceptance | State
---|---|---|---|---|---|---
S0 | Blank editor and fresh install | 0 | main, CI | themed size | blank editor, clean commands | B
T0 | Issue 9 review | 0–8 | text | all | catalog check, manual rendered review | I check only
R0 | Independent files, PDF, index | 0 | probes | synthetic | manual early risk checks | B for print and index probes, files open
G1 | Number, cross, warn, reflect | 1 | model | tiny, rectangle | grid invariants, rotation, connectivity | I, B for numbering
L1 | Protect cells, spans and pattern | 1 | model | locked | Gate 1 mirrored edit, locked paste | B, pattern unit tests
C1 | Match and recover clues | 1 | model | split | Gate 1 renumber and undo, retrieve clue | B
E1 | Menus, keyboard, panes, views | 1 | main | styles, rebus | keyboard, pane, views, manual Mac | B, Mac open
D9 | Vercel production migrations | Post-8 | vercel.json, scripts/migrate, scripts/migrations, db | local PostgreSQL with existing sample puzzle | upgrade, preserve row, repeat without changes | Local PGlite rehearsal, Vercel and Neon deployment open
S11 | Mobile solver | Post-8 | Solver, solver.css | 15×15 and 21×21 local share responses | tap, type, digits, erase, change direction, check, Done, rotate | Chrome and WebKit touch previews, 320 to 780 px, physical phones and VoiceOver open
S10 | Check square, word and partial puzzle | Post-8 | Solver, solve, puzzles API | styled CAT/ARE/TEN | check only filled squares, correct errors, change direction, edit before reply, stale revision, complete | B in Chrome at desktop and phone widths with temporary PostgreSQL and simulated account. Live deployment, VoiceOver and physical devices open
S9 | Local solving and shared versions | Post-8 | Solver, solve, Online, puzzles API, db | original CAT/ARE/TEN, partial 15×15 | open, enter letters, Tab, check, return to editor, share, update, stale check, revoke | B in Chrome using temporary PostgreSQL and simulated account, live deployment, VoiceOver and device checks open
E12 | Separate selections and whole words | 1 | main | partial 15×15 | toggle cell, add and shrink rectangle, style groups, select Across and Down, add second word | B in Mac Chrome, Safari and VoiceOver open
E11 | Cell style and highlight | 6 | CellStyle, cellPaint, main, solve, Solver, pdf | partial 15×15 and styled 5×5 | choose colors, cancel, apply outline to mixed selection, solve, export blank and solution | B in Chrome including narrow viewport and local share response, save, share, solve and reload with temporary PostgreSQL and simulated account, PDF images reviewed, production link, VoiceOver and physical devices open
E10 | Highlight missing clues | Post-8 | main, Clues, style, appearance | partial 15×15 | toggle, selected entry, save clue, reload, turn off | B for toggle in Chrome, palette contrast checked across all six themes, VoiceOver open
E9 | Words and clues together | Post-8 | main, style | partial 15×15 | Both, edit a clue, follow grid direction, reload on narrow screen | B in Chrome, VoiceOver open
E8 | Editor themes | Post-8 | Appearance, main, style | partial 15×15 | six palettes, System, preview, cancel, reload, narrow window, print | B in Chrome, physical devices and VoiceOver open
E7 | Online save dialog | Post-8 | Online, main, Account | simulated account | header action, sign-in prompt, current grid, save confirmation and linked copy | B in Chrome with simulated data, live account and VoiceOver open
E6 | Tab order within Across and Down | 1 | main | blank 15×15 | gate.spec covers next, previous, and wrap between directions | I, browser run pending
E5 | Inline clue style | Post-8 | Clues, clueFormat, main | 15×15 | overlapping bold and italic, edit, Enter, reload | B in Chrome, VoiceOver open
E4 | Filter Words and Clues | Post-8 | main, Icon, style | 15×15 | F6, text and entry number, no matches, clear, Enter and grid focus | B in Chromium, manual VoiceOver open
E3 | Uppercase fill preference | Post-8 | main, Clues, Construction | gate.spec | default on, mixed case, locked entries, rebus display, crossing patterns, reload and native spelling | Browser regression, manual text review open
E2 | Construction shortcuts and feedback | Post-8 | main, Icon, model, style | gate.spec, model.test, account.spec, online.spec | both crossing clues, locked letters and print, pane preferences, next incomplete entry, isolated blank, grid issues, statistics, account and cloud buttons | I, B, VoiceOver and physical devices open
E1m | Mobile grid, keyboard and zoom | 1, 8 | main, viewport, gridTouch, style | mobile.spec | touch entry, focus, simulated keyboard resize and pan, rotation, pinch, Fit, block cancellation | B in emulation, physical iOS Chrome, Safari and VoiceOver open
D1 | Region tools and structural edits | 1 | model, main | rectangle | drag, resize, region unit tests, manual tools sweep | I, B subset
P1 | Save, open, checkpoints, conflict | 1 | storage | locked | Gate 1 reload, quota, tabs, copy, migrate | B
F2 | PUZ and CCXML input, losses and export | 2 | adapters | independent pair needed | manual Gate 2 and format table | B, X tiny PUZ with puzpy only
W3 | Lists, search, fit, replace | 3 | index | CAT CAR CAN CAP | manual Gate 3 | B, full scale and extended imports open
A4 | Guided, automatic, refill, analysis | 4 | solver | tiny, impossible | manual Gate 4 and brute force | B whole fill, Stop, Resume and invalidation, I enumeration and region, continuous analysis open
Q5 | Quality, themes, rebuses, inventory | 5 | analysis | sunday, rebus | manual Gate 5 | B basic theme placement, I 21×21, opposite corners, three alternatives and rebus, full benchmark open
K6 | Clues, bank, styles, proof | 6 | clues | split, styles | manual Gate 6 | B links, color, proof, I bulk editing, expanded styling open
P7a | NYT 2020 sample layout and uppercase fill | 7 | Publish, submission, pdf, puz, xml, main | mixed-case 15×15, long clues, styled cells | author block, first-page grid, uppercase answers, two-column clue rows | Chrome preview and download, PDFKit raster comparison to supplied sample, PUZ and CCXML inspection. Current submission rules, physical print and VoiceOver open
P7 | Layout, profiles and packages | 7 | PDF | sunday | manual Gate 7 and profile table | B automatic preview, invalid margin, reset, PDF download, anonymous cover fields, grouped checks, narrow viewport and focus return in Chrome, X sample extraction only, current Times requirements and portal unverified
M8 | Offline, accessibility, performance, parity | 8 | integration | all | offline shell and favicon, manual release matrix and manual audit | B three engines and offline, manual release gates open
U1 | Optional email account | Post-8 | Account, auth | account.spec, live Neon main | sign up, retrieve session, reload, sign out, sign in, preserve local edits | Live Chromium, verification email and deployed origin open
U2 | Google sign-in | Post-8 | Account, auth, main | online.spec | provider redirect, callback, restore session | Live redirect, simulated return, production credentials and consent open
U3 | Private online puzzles | Post-8 | Online, cloud, api/puzzles, db/puzzles | api-build.test, online.spec, Neon main | packaged function startup, save, open, edit, retry, conflict, copy, remove, isolation | Local Vercel builder, live Chromium plus simulated offline and conflict tests, production retest open

See docs/release.md for the manual matrix and timing probe. See docs/formats.md for external checks.

Original drafts in fixtures/grids.mjs and expected.json were written for this repository. No third-party data or fonts bundled. Coordinates are zero-based row-major. Extras describe setup, including the deliberately impossible list. External puzzle files, expected values and screenshots remain unavailable. Keep permission records and private comparisons in ignored private/. CCW and compiled lists are gaps. No parity claim.

S11 follow-up · Confirmed physical key input without a keypad on a narrow touch desktop and keypad availability on a simulated iPhone in Chrome. Device identification uses browser-reported platform and touch capabilities.

S9 regression | Shared progress | Post-8 | Solver | mocked 15x15 | restore legacy save, type, update link and reload | Passed Chromium, Firefox and WebKit. Live update open.
S9 clue update | Same link, revised active clue and saved letters after reload | Passed Chromium, Firefox and WebKit with mocked revisions.
S10 menu | Check menu and solver grid | Post-8 | Solver, solver.css | mocked 15x15 | phone and keyboard menu, three checks, dismiss, saved letters unchanged | Passed Chromium at 320 to 1280 px. Reviewed Classic, Ink, Paper, Midnight and Neon. Local upgrade from the prior production build kept saved letters. Firefox, WebKit, physical phones and VoiceOver open.
