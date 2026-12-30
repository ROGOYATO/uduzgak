import { RelativeReorder } from './RelativeReorder'
import type { MoveDirection } from './domain/manual-order'

interface Item {
  id: string
  name: string
}

type Drop = (source: string, target: string) => void | boolean

interface HierarchyOrderProps {
  kind: 'project' | 'list'
  item: Item
  siblings: () => ReadonlyArray<Item>
  move?: (id: string, direction: MoveDirection) => void | boolean
  before?: Drop
  after?: Drop
}

export function HierarchyOrder({ kind, item, siblings, move, before, after }: HierarchyOrderProps) {
  const label = `${kind === 'project' ? 'list' : 'section'} ${item.name}`
  const format = `application/x-uduzgak-${kind}`

  function dropTarget(position: 'before' | 'after', drop: Drop) {
    return (
      <button type="button" aria-label={`Drop ${position} ${label}`}
        onDragOver={event => event.preventDefault()}
        onDrop={event => {
          event.preventDefault()
          const source = event.dataTransfer.getData(format)
          if (source && source !== item.id) {drop(source, item.id)}
        }}>{position === 'before' ? 'Before' : 'After'}</button>
    )
  }

  return (
    <div className="hierarchy-order">
      {before && (
        <>
          <div className="workspace-native-drag">
            <button type="button" draggable aria-label={`Drag ${label}`} title="Drag to another row"
              onDragStart={event => {
                event.dataTransfer.setData(format, item.id)
                event.dataTransfer.effectAllowed = 'move'
              }}>⠿</button>
            {dropTarget('before', before)}
            {after && dropTarget('after', after)}
          </div>
          <RelativeReorder compact label={label}
            getCandidates={() => siblings().filter(other => other.id !== item.id).map(other => ({ id: other.id, label: other.name }))}
            onMoveBefore={other => before(item.id, other.id)}
            onMoveAfter={after && (other => after(item.id, other.id))} />
        </>
      )}
      {move && (
        <>
          <button type="button" aria-label={`Move ${label} up`} onClick={() => move(item.id, 'up')}>↑</button>
          <button type="button" aria-label={`Move ${label} down`} onClick={() => move(item.id, 'down')}>↓</button>
        </>
      )}
    </div>
  )
}
