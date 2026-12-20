import { empty, key, type Project } from './model.ts'

// Build from an allowlist so new author-only fields stay private.
export function playGrid(p: Project): Project {
  const ids = new Set(p.entries.map((e) => e.id))
  return {
    version: 1,
    title: p.title,
    author: p.author,
    copyright: p.copyright,
    width: p.width,
    height: p.height,
    notes: '',
    lost: [],
    next: p.next,
    pattern: false,
    symmetry: 'none',
    cells: p.cells.map(({ block, circle, label, shade, outline, ink, numberInk }) => ({
      ...empty(),
      block,
      circle,
      label,
      shade,
      outline,
      ink,
      numberInk,
    })),
    entries: p.entries.map(({ id, at, dir, clue, marks, refs }) => ({
      id,
      at,
      dir,
      clue,
      marks,
      refs: refs.filter((ref) => ids.has(ref)),
      locked: false,
      review: false,
      answer: at.map(() => ''),
    })),
  }
}

export function hasSolution(p: Project) {
  return p.cells.some((c) => !c.block) && p.cells.every((c) => c.block || !!c.token.trim())
}

export function correct(p: Project, guesses: unknown) {
  return (
    Array.isArray(guesses) &&
    guesses.length === p.cells.length &&
    p.cells.every(
      (c, i) => c.block || (typeof guesses[i] === 'string' && key(guesses[i]) === key(c.token)),
    )
  )
}
