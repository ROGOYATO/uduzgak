import type { Node } from './api'

const shapes = {
  folder: 'M3 6.5A1.5 1.5 0 0 1 4.5 5h4l2 2.5h9A1.5 1.5 0 0 1 21 9v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18z',
  list: 'm3.5 6 1.5 1.5L8 4.5M12 6h9M3.5 13 5 14.5l3-3M12 13h9M4 20h3M12 20h9',
  chat: 'M20.5 15a1.5 1.5 0 0 1-1.5 1.5H8.5L4 20.5v-15A1.5 1.5 0 0 1 5.5 4H19a1.5 1.5 0 0 1 1.5 1.5zM8 8.5h8.5M8 12h5',
  note: 'M20 14V5.5A1.5 1.5 0 0 0 18.5 4h-13A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H14zM14 20v-4.5a1.5 1.5 0 0 1 1.5-1.5H20',
  doc: 'M13.5 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-11zM13.5 3v5.5H19M8.5 13h7M8.5 16.5h7',
  lock: 'M7 10.5h10a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-5.5a2 2 0 0 1 2-2ZM8 10.5V8a4 4 0 0 1 8 0v2.5',
  people: 'M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.5 19.5c0-3 2.9-5 6.5-5s6.5 2 6.5 5M16 4.9a3.5 3.5 0 0 1 0 6.2M18 14.8c2.1.7 3.5 2.4 3.5 4.7',
  file: 'M13.5 3H6.5A1.5 1.5 0 0 0 5 4.5v15A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-11zM13.5 3v5.5H19',
  plus: 'M12 5v14M5 12h14',
  upload: 'M12 16V4.5M7 9l5-5 5 5M4 16v2.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V16',
  download: 'M12 4v11.5M7 11l5 5 5-5M4 16v2.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V16',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  chevron: 'm9 5 7 7-7 7',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13M15.5 15.5 21 21',
  close: 'm6 6 12 12M18 6 6 18',
  sidebar: 'M4.5 4.5h15A1.5 1.5 0 0 1 21 6v12a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18V6a1.5 1.5 0 0 1 1.5-1.5M9.5 4.5v15',
  attach: 'm20 11.5-8 8a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.4 8.4a1.7 1.7 0 0 1-2.4-2.4l7.6-7.7',
  flag: 'M5.5 21V4.5h12l-2.5 4 2.5 4h-12',
  date: 'M5.5 5h13A1.5 1.5 0 0 1 20 6.5v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-12A1.5 1.5 0 0 1 5.5 5M4 10h16M8 3v4M16 3v4',
  camera: 'M4.5 6h9A1.5 1.5 0 0 1 15 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 3 16.5v-9A1.5 1.5 0 0 1 4.5 6M15 10.5 21 7v10l-6-3.5',
  microphone: 'M12 14.5a3 3 0 0 0 3-3v-5a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3',
  off: 'M4 4l16 16',
} as const

export type IconName = keyof typeof shapes

export function Icon({ name, off = false }: { name: IconName; off?: boolean }) {
  return <svg className="icon" data-name={name} viewBox="0 0 24 24" aria-hidden="true">
    <path d={shapes[name]} />
    {off && <path d={shapes.off} />}
  </svg>
}

export function KindIcon({ kind }: { kind: Node['kind'] }) {
  return <span className="kind-icon" data-kind={kind}><Icon name={kind} /></span>
}
