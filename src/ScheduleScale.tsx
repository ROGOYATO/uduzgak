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
