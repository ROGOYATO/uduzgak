import { useState } from 'react'

const dayMs = 86_400_000
export const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / dayMs
export const dayDate = (day: number) => new Date(day * dayMs).toISOString().slice(0, 10)

const tickFormat = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', timeZone: 'UTC' })

function tickOffsets(span: number) {
  const count = Math.min(span, 8)
  return Array.from({ length: count }, (_, i) => Math.floor(i * span / count))
}

export function scheduleGrid(span: number) {
  const lines = tickOffsets(span).map(offset => {
    const x = `${offset / span * 100}%`
    return `linear-gradient(to right, transparent ${x}, var(--line) ${x} calc(${x} + 1px), transparent calc(${x} + 1px))`
  })
  return { backgroundImage: lines.join(',') }
}

export function ScheduleScale({ first, span }: { first: number; span: number }) {
  if (!Number.isFinite(first) || span < 1) {return null}
  return <div className="schedule-scale" aria-hidden="true">
    <strong>Task name</strong>
    <div className="scale-ticks">
      {tickOffsets(span).map(offset => {
        const day = first + offset
        return <time key={day} dateTime={dayDate(day)} title={dayDate(day)}
          style={{ left: `${offset / span * 100}%` }}>{tickFormat.format(day * dayMs)}</time>
      })}
    </div>
  </div>
}

type Period = 'Fit' | 'Week' | 'Month' | 'Year'

function periodBounds(anchor: number, period: Period) {
  const date = new Date(dayDate(anchor))
  if (period === 'Week') {
    const start = anchor - (date.getUTCDay() + 6) % 7
    return [start, Math.min(start + 6, dayNumber("9999-12-31"))]
  }
  date.setUTCDate(1)
  if (period === 'Year') {date.setUTCMonth(0)}
  const start = date.getTime() / 86_400_000
  date.setUTCMonth(date.getUTCMonth() + (period === 'Year' ? 12 : 1))
  return [start, date.getTime() / 86_400_000 - 1]
}

export function useScheduleRange(earliest: number, latest: number, view: 'Gantt' | 'Timeline') {
  const [period, setPeriod] = useState<Period>('Fit')
  const [anchor, setAnchor] = useState<number>()
  const hasDates = Number.isFinite(earliest)
  const [first, last] = !hasDates || period === 'Fit' ? [earliest, latest] : periodBounds(anchor ?? earliest, period)
  const span = last - first + 1
  const controls = hasDates && <div className="date-actions" role="group" aria-label={`${view} range`}>
      {(['Fit', 'Week', 'Month', 'Year'] as const).map(value =>
        <button key={value} type="button" aria-pressed={period === value} onClick={() => {
          setAnchor(value === 'Fit' ? undefined : anchor ?? earliest)
          setPeriod(value)
        }}>{value}</button>)}
      {period !== 'Fit' && <span className="period-pager">
        <button type="button" aria-label="Previous period" disabled={first <= dayNumber('0001-01-01')} onClick={() => setAnchor(first - 1)}>‹</button>
        <small aria-live="polite">{dayDate(first)} to {dayDate(last)}</small>
        <button type="button" aria-label="Next period" disabled={last >= dayNumber('9999-12-31')} onClick={() => setAnchor(last + 1)}>›</button>
      </span>}
    </div>
  return { first, last, span, controls, fit: period === 'Fit' }
}
