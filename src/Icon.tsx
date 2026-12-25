const paths = {
  filter: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  clearFilter: 'M6 6l12 12M18 6 6 18',
  expand: 'm6 9 6 6 6-6',
  undo: 'M8 4 3 9l5 5M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'm16 4 5 5-5 5m4-5H10a6 6 0 0 0 0 12h3',
  tool: 'M4 4h16v16H4z',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 15v2',
  unlock: 'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0M12 15v2',
  style: 'M3 3h18v18H3zM18 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0Z',
  editClue: 'M4 16 16 4a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4',
  zoomOut: 'M5 12h14',
  zoomIn: 'M5 12h14M12 5v14',
  pane: 'M3 4h18v16H3zM14 4v16',
  upload: 'M5 17a5 5 0 0 1 1-9 6.5 6.5 0 0 1 12.5 1A4.5 4.5 0 0 1 19 18M12 21V10m-4 4 4-4 4 4',
  check: 'M4 12l5 5L20 6',
  online: 'M7 19a5 5 0 1 1 0-10 6 6 0 0 1 11.7 1.5A4.3 4.3 0 0 1 18 19Z',
  account: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 7 0 0 1 16 0',
}
export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill={name === 'tool' ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  )
}
