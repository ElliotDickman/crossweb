# Interchange evidence

Field | PUZ | Compiler XML
---|---|---
Header | 1.2–1.4 and 2.0 input, Latin-1 1.3 output, checksum and scramble checks | UTF-8 rectangular puzzle, bounded grid, no DTD or external entities
Grid | row-major blocked grids, shared starts Across first, complete answers required for output | explicit cells and rectangular runs, positive word IDs, missing solution attributes rejected, empty attributes allow drafts
Clues | plain, numbered order, title, author, copyright, notes | word references, basic linked spans on input, bold and italic runs, creator and description
Style | GEXT circle, GRBS and RTBL, first-letter display by default | shade, circle, number, full token
Private | player grid and RUSR separate, retained in original, excluded from new output | extra attributes remain in original
Limitations | strict headers, no preamble, scrambled or diagramless support. UTF-8 variants need more tests | no barred or reversed words, incomplete extension and custom clue group support. Links need explicit conversion

Source files are stored separately with the IndexedDB row. The export dialog lists construction data omitted from publication. Keep a native backup. Unknown XML variants need independent validation before relying on conversions.

2026-12-16. Used [PUZ notes](https://github.com/alexdej/puzpy/blob/master/FileFormat.md) and [Compiler XML schema](https://crossword.info/xml/rectangular-puzzle.xsd). Independent local test with puzpy 0.7.0 (MIT, validation only in ignored private/checks) wrote a 3×3 Tiny puzzle, CAT / ARE / TEN, six clues 1–6, notes and partial player grid. Crossweb decoded it and puzpy reopened the new PUZ with all six clues, notes, solution and blank player state. No Across Lite or Crossword Compiler verification. lxml rejected the published schema's br substitution group before document validation. Browser round trips are internal evidence only.
