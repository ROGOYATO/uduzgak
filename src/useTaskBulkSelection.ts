import { useMemo, useState } from 'react'
import { errorMessage } from './workspace-ui-error'

/** Selection survives filters; commands receive only the currently visible IDs. */
function useSelection(visibleIds: Array<string>, reportError: (message: string | null) => void) {
  const [ids, setIds] = useState<Array<string>>([])
  const visibleSet = useMemo(() => new Set(visibleIds), [visibleIds])
  const selected = ids.filter(id => visibleSet.has(id))
  const selectedSet = new Set(selected)

  function change(id: string, checked: boolean) {
    setIds(current => checked
      ? current.includes(id) ? current : [...current, id]
      : current.filter(candidate => candidate !== id))
  }

  function changeAll(checked: boolean) {
    setIds(current => {
      const next = new Set(current)
      for (const id of visibleIds) {
        if (checked) {next.add(id)}
        else {next.delete(id)}
      }
      return [...next]
    })
  }

  function run(action: () => void | boolean) {
    try {
      if (action() === false) {return false}
      setIds([])
      reportError(null)
      return true
    } catch (error) {
      reportError(errorMessage(error))
      return false
    }
  }

  return {
    selected, selectedSet, visibleSet,
    allSelected: visibleIds.length > 0 && visibleIds.every(id => selectedSet.has(id)),
    change, changeAll, replace: setIds, run,
  }
}

export function useTaskBulkSelection(
  visibleIds: Array<string>,
  archivedIds: Array<string>,
  reportError: (message: string | null) => void,
) {
  const active = useSelection(visibleIds, reportError)
  const archived = useSelection(archivedIds, reportError)
  const [enabled, setEnabled] = useState(false)
  const [pendingIds, setPendingIds] = useState<Array<string>>([])
  const [notice, setNotice] = useState('')
  const deletePending = pendingIds.length > 0 && pendingIds.length === active.selected.length &&
    pendingIds.every(id => active.selectedSet.has(id))

  function setDeletePending(pending: boolean) {
    setPendingIds(pending ? active.selected : [])
  }

  function change(id: string, checked: boolean) {
    setNotice('')
    setDeletePending(false)
    if (checked) {setEnabled(true)}
    active.change(id, checked)
  }

  function changeAll(checked: boolean) {
    setNotice('')
    setDeletePending(false)
    if (checked) {setEnabled(true)}
    active.changeAll(checked)
  }

  function select(ids: Array<string>) {
    if (ids.length === 0) {return}
    setEnabled(true)
    setNotice('')
    active.replace(ids)
    setDeletePending(false)
  }

  function exit() {
    setNotice('')
    active.replace([])
    setDeletePending(false)
    setEnabled(false)
  }

  function run(action: () => void | boolean, verb = 'Updated') {
    const count = active.selected.length
    if (count && active.run(action)) {
      setDeletePending(false)
      setNotice(`${verb} ${count} ${count === 1 ? 'task' : 'tasks'}`)
    }
  }

  return {
    active: { ...active, change, changeAll, run },
    archived: {
      ...archived,
      changeAll: (checked: boolean) => archived.replace(checked ? archivedIds : []),
    },
    enabled, notice, deletePending, setDeletePending, select, exit,
  }
}
