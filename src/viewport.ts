// On phones the visual viewport can shrink and pan independently of the
// layout viewport. Keep the browser's pinch zoom and document pan intact.
export function watchViewport() {
  if (!window.visualViewport) return
  const viewport = window.visualViewport
  const style = document.documentElement.style
  let frame = 0
  function update() {
    frame = 0
    if (Math.abs(viewport.scale - 1) > 0.01) return
    style.setProperty('--visible-height', viewport.height + 'px')
    style.setProperty('--visible-top', viewport.offsetTop + 'px')
    const field = document.activeElement
    if (!(field instanceof HTMLElement) || !field.matches('input:not(.grid-input), textarea, select'))
      return
    // Scroll the pane or dialog, never the outer document. Leave room for
    // sticky actions, including on keyboards that move the viewport in steps.
    const scroller = field.closest<HTMLElement>('.tools, dialog')
    if (!scroller) return
    const box = scroller.getBoundingClientRect(),
      rect = field.getBoundingClientRect()
    const top = box.top + (scroller.querySelector(':scope > header')?.clientHeight ?? 0) + 6
    const bottom = box.bottom - (scroller.querySelector(':scope > form > footer')?.clientHeight ?? 0) - 6
    if (rect.top < top) scroller.scrollTop += rect.top - top
    else if (rect.bottom > bottom) scroller.scrollTop += Math.min(rect.top - top, rect.bottom - bottom)
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update)
  }
  update()
  viewport.addEventListener('resize', schedule)
  viewport.addEventListener('scroll', schedule)
  window.addEventListener('resize', schedule)
  document.addEventListener('focusin', schedule)
  document.addEventListener('focusout', schedule)
  return () => {
    cancelAnimationFrame(frame)
    viewport.removeEventListener('resize', schedule)
    viewport.removeEventListener('scroll', schedule)
    window.removeEventListener('resize', schedule)
    document.removeEventListener('focusin', schedule)
    document.removeEventListener('focusout', schedule)
  }
}

export function revealCursor(box: HTMLElement) {
  const target = box.querySelector<HTMLElement>('[tabindex="0"]')
  if (!target) return
  const cell = target.getBoundingClientRect(),
    bounds = box.getBoundingClientRect()
  const dx = cell.left - bounds.left,
    dy = cell.top - bounds.top
  if (dx < 2) box.scrollLeft += dx - 2
  else if (dx + cell.width > box.clientWidth - 2) box.scrollLeft += dx + cell.width - box.clientWidth + 2
  if (dy < 2) box.scrollTop += dy - 2
  else if (dy + cell.height > box.clientHeight - 2)
    box.scrollTop += dy + cell.height - box.clientHeight + 2
}
