import type { ReactNode } from 'react'

export function FirstStep({ project = false, children }: { project?: boolean; children: ReactNode }) {
  return (
    <div className="first-step">
      <svg aria-hidden="true" width="208" height="130" viewBox="0 0 208 130" fill="none">
        <ellipse cx="104" cy="112" rx="76" ry="7" fill="#eeecf9" />
        <g transform="rotate(-12 92 72)">
          <rect x="46" y="21" width="104" height="82" rx="11" fill="#e2dcff" stroke="#b7a6ed" />
          <path d="M46 42H150" stroke="#b7a6ed" />
          <circle cx="57" cy="32" r="3" fill="#9d88e7" />
          <circle cx="67" cy="32" r="3" fill="#9d88e7" />
        </g>
        <g transform="rotate(6 110 76)">
          <rect x="63" y="32" width="106" height="76" rx="10" fill="#d1c6f8" />
          <rect x="62" y="28" width="106" height="76" rx="10" fill="white" stroke="#a395d7" strokeWidth="1.5" />
          <path d="M94 48H148M94 66H133M94 84H119" stroke="#ddd9f1" strokeWidth="5" strokeLinecap="round" />
          <circle cx="80" cy="48" r="6" fill="#7254dc" />
          <path d="m77 48 2 2 4-4" stroke="white" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="80" cy="66" r="5" stroke="#c8c1e3" strokeWidth="2" />
          <circle cx="80" cy="84" r="5" stroke="#c8c1e3" strokeWidth="2" />
        </g>
        <circle cx="153" cy="92" r="20" fill="#19b68d" stroke="white" strokeWidth="3" />
        <path d="m145 92 5 5 11-12" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M32 52q0 10 10 10-10 0-10 10 0-10-10-10 10 0 10-10" fill="#906eec" />
        <path d="M178 20q0 12 12 12-12 0-12 12 0-12-12-12 12 0 12-12" fill="#ffb42e" />
        <circle cx="51" cy="14" r="3" fill="#56cbb3" />
      </svg>
      <h3>{project ? 'Create your first project' : 'Add your first task'}</h3>
      {children}
    </div>
  )
}
