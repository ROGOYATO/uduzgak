const day = 86_400_000

export function fileSize(bytes: number) {
  if (bytes < 1024) {return bytes + ' B'}
  return bytes < 1_048_576 ? (bytes / 1024).toFixed(1) + ' KB' : (bytes / 1_048_576).toFixed(1) + ' MB'
}

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
}

function daysFromToday(date: Date) {
  return Math.round((startOfDay(date) - startOfDay(new Date())) / day)
}

function shortDate(date: Date) {
  const thisYear = date.getFullYear() === new Date().getFullYear()
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: thisYear ? undefined : 'numeric' })
}

/** "14:05" today, otherwise the date. */
export function changedAt(time: number) {
  const date = new Date(time)
  return daysFromToday(date) === 0 ? date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : shortDate(date)
}

export function sentAt(time: number) {
  const date = new Date(time)
  const clock = date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
  return daysFromToday(date) === 0 ? clock : shortDate(date) + ', ' + clock
}

export function dueDate(value: string) {
  const [year, month, date] = value.split('-').map(Number)
  const due = new Date(year, month - 1, date)
  const days = daysFromToday(due)
  const near = { '-1': 'Yesterday', 0: 'Today', 1: 'Tomorrow' }[String(days)]
  return { label: near ?? shortDate(due), late: days < 0 }
}
