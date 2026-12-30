import type { CSSProperties } from 'react'

const paths = {
  teamFolder: 'M3 6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0M8 18a4 4 0 0 1 8 0',
  chat: 'M4 4h16v13H9l-5 4zM8 9h8M8 13h5',
  people: 'M15 21v-2a6 6 0 0 0-12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 4a4 4 0 0 1 0 7m1 3a6 6 0 0 1 4 6',
  tag: 'M3 3h9l10 10-9 9L3 12zM8 8h.5',
  upload: 'M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5',
  download: 'M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5',
  storage: 'M3 4h18v7H3zM3 14h18v7H3zM7 7.5h.5M7 17.5h.5',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 15v2',
  links: 'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
  clip: 'M20 12l-8 8a6 6 0 0 1-8-8L14 2a4 4 0 0 1 6 6L10 18a2 2 0 0 1-3-3l9-9',
  copy: 'M9 9h12v12H9zM5 15H3V3h12v2',
  archive: 'M3 4h18v5H3zM5 9v11h14V9M10 13h4',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  chevron: 'M9 5l7 7-7 7',
  panel: 'M3 4h18v16H3zM9 4v16',
  pencil: 'M4 16L16 4l4 4L8 20H4zM14 6l4 4',
  check: 'M5 12l5 5 9-10',
  flag: 'M5 21V4c4-4 9 4 15 0v10c-6 4-11-4-15 0',
  folder: 'M3 6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  plus: 'M5 12h14M12 5v14',
  history: 'M3 12a9 9 0 1 0 2-6L3 8M3 3v5h5M12 7v5l3 2',
  more: 'M5 12h.5M12 12h.5M19 12h.5',
  close: 'M6 6l12 12M18 6 6 18',
  settings: 'M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 16h6M17 13v6',
  list: 'M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5',
  board: 'M3 4h4v15H3zM10 4h4v9h-4zM17 4h4v12h-4z',
  calendar: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4M8 15h1M14 15h1',
  table: 'M3 4h18v16H3zM3 10h18M3 15h18M10 4v16',
  timeline: 'M6 3v18M3 6h6M3 16h6M13 6h8M13 16h5',
  gantt: 'M3 3v18h18M7 6h7M11 11h9M8 16h8',
  'workspace-content': 'M5 4h14v16H5zM8 11l3 3 5-6',
  page: 'M5 3h9l5 5v13H5zM14 3v6h5M9 13h6M9 17h4',
  microphone: 'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 10v2a7 7 0 0 0 14 0v-2M12 19v3',
  muted: 'M3 3l18 18M9 5a3 3 0 0 1 6 0v6M5 10v2a7 7 0 0 0 11 6M19 10v2l-.3 2M12 19v3',
  cameraOff: 'M3 3l18 18M8 6h7v5m0 3v4H3V6m12 4 6-4v11',
  leave: 'M2 14v-2a15 15 0 0 1 20 0v2l-1 2-5-2v-3a12 12 0 0 0-8 0v3l-5 2z',
  video: 'M3 6h12v12H3zM15 10l6-4v12l-6-4',
  send: 'M3 4l18 8-18 8 4-8zM7 12h14',
  'workspace-data-sync': 'M4 11a8 8 0 0 1 14-4l2 2m0-5v5h-5M20 13a8 8 0 0 1-14 4l-2-2m0 5v-5h5',
  filters: 'M3 7h5m4 0h9M3 17h10m4 0h4M8 5h4v4H8zM13 15h4v4h-4z',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
}

// Share the same artwork across repeated row controls without mounting an SVG tree per button.
function mask(name: keyof typeof paths) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${name === 'flag' ? 'black' : 'none'}" stroke="black" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

export const taskIconMasks: CSSProperties & Record<`--icon-${string}`, string> = {
  '--icon-calendar': mask('calendar'),
  '--icon-flag': mask('flag'),
  '--icon-more': mask('more'),
  '--icon-pencil': mask('pencil'),
}

export function WorkspaceIcon({ name }: { name: keyof typeof paths }) {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[name]} />
    </svg>
  )
}
