import { useLayoutEffect, useRef, type RefObject, type PointerEvent } from 'react'

type Point = { x: number; y: number }
type Contact = Point & { start: Point }
export function useGridTouch(
  board: RefObject<HTMLDivElement | null>,
  zoom: number,
  size: number,
  setZoom: (n: number) => void,
  cancelStroke: () => void,
) {
  const contacts = useRef(new Map<number, Contact>()).current
  const dragged = useRef(false)
  const pinch = useRef<{ distance: number; scale: number; cell: Point } | null>(null)
  const anchor = useRef<{ cell: Point; center: Point } | null>(null)
  function pair() {
    const [a, b] = contacts.values()
    return {
      distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    }
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== 'touch') {
      dragged.current = false
      return
    }
    if (!contacts.size) dragged.current = false
    const point = { x: e.clientX, y: e.clientY }
    contacts.set(e.pointerId, { ...point, start: point })
    if (contacts.size < 2) return
    e.stopPropagation()
    e.preventDefault()
    if (contacts.size > 2) return
    dragged.current = true
    cancelStroke()
    const { center, distance } = pair()
    const rect = e.currentTarget.getBoundingClientRect()
    pinch.current = {
      distance,
      scale: zoom,
      cell: { x: (center.x - rect.left) / size, y: (center.y - rect.top) / size },
    }
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const contact = contacts.get(e.pointerId),
      box = board.current
    if (!contact || !box) return
    const dx = contact.x - e.clientX,
      dy = contact.y - e.clientY
    contact.x = e.clientX
    contact.y = e.clientY
    if (pinch.current && contacts.size >= 2) {
      const { center, distance } = pair()
      const initial = pinch.current
      anchor.current = { cell: initial.cell, center }
      setZoom(Math.max(0.5, Math.min(5, (initial.scale * distance) / initial.distance)))
    } else if (!pinch.current && !e.currentTarget.classList.contains('painting')) {
      if (Math.hypot(contact.start.x - contact.x, contact.start.y - contact.y) > 6)
        dragged.current = true
      if (dragged.current) {
        box.scrollLeft += dx
        box.scrollTop += dy
      }
    }
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    contacts.delete(e.pointerId)
    if (!contacts.size) pinch.current = null
  }
  useLayoutEffect(() => {
    const grid = board.current?.querySelector('[role=grid]')
    if (grid && anchor.current) {
      const rect = grid.getBoundingClientRect(),
        { cell, center } = anchor.current
      board.current!.scrollLeft += rect.left + cell.x * size - center.x
      board.current!.scrollTop += rect.top + cell.y * size - center.y
      anchor.current = null
    }
  }, [board, size, zoom])
  return {
    onPointerDownCapture: down,
    onPointerMove: move,
    onPointerUp: end,
    onPointerCancel: end,
    onClickCapture: (ev: React.MouseEvent) => {
      if (ev.detail && dragged.current) {
        ev.preventDefault()
        ev.stopPropagation()
      }
    },
  }
}
