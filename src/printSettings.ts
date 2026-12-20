export const formats = ['blank', 'solution', 'manuscript', 'answers', 'cover', 'nyt'] as const
export const fields = [
  'byline',
  'email',
  'phone',
  'address',
  'category',
  'description',
  'instructions',
  'comments',
  'published',
] as const
export type Contact = Record<(typeof fields)[number], string>
export const authorFields = ['byline', 'address', 'email'] as const
export const profile = {
  sample:
    'https://static01.nyt.com/packages/other/crossword/puzzle-media/shared/Sample-Submission-2020.pdf',
  version: 1,
  name: 'nyt',
  verified: false,
  checked: '2026-12-16',
  source: 'https://www.nytimes.com/article/submit-crossword-puzzles-the-new-york-times.html',
  portal: 'https://www.nytimes.com/puzzles/submissions/crossword',
}
export const initial = {
  paper: 'letter',
  width: 612,
  height: 792,
  margin: 42,
  columns: 2,
  fontSize: 11,
  cellSize: 0,
  numbered: true,
  anonymous: true,
  pdfTitle: true,
  includeAuthor: false,
  grayscale: false,
}
export type Settings = typeof initial
export type Output = { settings: Settings; format: (typeof formats)[number]; contact: Partial<Contact> }
