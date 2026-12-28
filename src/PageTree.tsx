import type { ReactNode } from 'react'
import type { KnowledgeDocument } from './domain/knowledge-document'
import type { TaskList } from './domain/task-list'
import { WorkspaceIcon } from './WorkspaceIcon'

export function pagePath(id: string) {
  return 'workspace-pages/' + encodeURIComponent(id)
}

interface Branch {
  folders: Map<string, Branch>
  items: Array<ReactNode>
  current?: boolean
}

export function PageTree({ pages, lists = [], active, selectedList, select, counts }: {
  pages: ReadonlyArray<KnowledgeDocument>
  lists?: ReadonlyArray<TaskList>
  active: string
  selectedList?: string
  select?: (projectId: string, listId: string) => void
  counts?: ReadonlyMap<string, number>
}) {
  const root: Branch = { folders: new Map(), items: [] }
  function append(folder: string | undefined, current: boolean, row: ReactNode) {
    let branch = root
    for (const name of folder?.split('/') ?? []) {
      const child: Branch = branch.folders.get(name) ?? { folders: new Map(), items: [] }
      if (current) {child.current = true}
      branch.folders.set(name, child)
      branch = child
    }
    branch.items.push(row)
  }
  for (const list of lists) {
    append(list.folder, selectedList === list.id,
      <button key={'list-' + list.id} type="button" className="workspace-project-choice"
        aria-pressed={selectedList === list.id} title={list.name} onClick={() => select?.(list.projectId, list.id)}>
        <WorkspaceIcon name="list" /><span>{list.name}</span><small>{counts?.get(list.id) ?? 0}</small>
      </button>)
  }
  for (const page of pages) {
    const path = pagePath(page.id)
    append(page.folder, active === path,
      <a key={path} href={'#' + path} title={page.title} aria-current={active === path ? 'page' : undefined}>
        <WorkspaceIcon name={page.kind === 'note' ? 'pencil' : 'page'} /><span>{page.title}</span>
      </a>)
  }
  function render(branch: Branch): ReactNode {
    return <div className="page-tree">
      {Array.from(branch.folders, ([name, child]) => (
        <details key={name} open={child.current || undefined}>
          <summary><WorkspaceIcon name="folder" /><span>{name}</span></summary>
          {render(child)}
        </details>
      ))}
      {branch.items}
    </div>
  }
  return render(root)
}
