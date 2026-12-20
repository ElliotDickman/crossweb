import type { Cell } from './model.ts'

export type StylePatch = Partial<
  Pick<Cell, 'shade' | 'circle' | 'outline' | 'label' | 'ink' | 'numberInk'>
>

export function applyStyle(cell: Cell, patch: StylePatch) {
  if (cell.block) return
  Object.assign(cell, patch)
  if (!cell.ink) delete cell.ink
  if (!cell.numberInk) delete cell.numberInk
  if (!cell.outline) delete cell.outline
}

export function darkShade(shade: string) {
  if (!shade) return false
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(shade.slice(i, i + 2), 16))
  return r * 0.299 + g * 0.587 + b * 0.114 < 135
}

export function cellPaint(c: Cell) {
  return {
    ['--paper' as string]: c.block ? 'black' : c.shade || 'white',
    backgroundColor: c.block ? undefined : c.shade || undefined,
    color: !c.block && darkShade(c.shade) ? 'white' : undefined,
  }
}
