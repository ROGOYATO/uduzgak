import { Actions } from './ItemActions'
import type { Organize } from './ItemActions'
import type { TreeFile } from './Files'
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
  path: string
}

export function PageTree({ projects, files, openFile, projectId, paths, organize, expanded, pages, lists = [], active, selectedList, select, counts }: {
  files?: Array<TreeFile>
  openFile?: (file: TreeFile) => void
  projects?: Array<{ folder?: string; current: boolean; row: ReactNode }>
  projectId?: string
  organize?: Organize
  paths?: ReadonlySet<string>
  expanded?: boolean
  pages: ReadonlyArray<KnowledgeDocument>
  lists?: ReadonlyArray<TaskList>
  active: string
  selectedList?: string
  select?: (projectId: string, listId: string) => void
  counts?: ReadonlyMap<string, number>
}) {
  const root: Branch = { path: '', folders: new Map(), items: [] }
  function append(folder: string | undefined, current: boolean, row?: ReactNode) {
    let branch = root
    for (const name of folder?.split('/') ?? []) {
      const child: Branch = branch.folders.get(name) ?? { path: branch.path ? branch.path + '/' + name : name, folders: new Map(), items: [] }
      if (current) {child.current = true}
      branch.folders.set(name, child)
      branch = child
    }
    if (row) {branch.items.push(row)}
  }
  for (const path of paths ?? []) {append(path, false)}
  for (const project of projects ?? []) {append(project.folder, project.current, project.row)}
  for (const list of lists) {
    append(list.folder, selectedList === list.id,
      <div className="item-row" key={'list-' + list.id}>
      <button type="button" className="workspace-project-choice"
        aria-pressed={selectedList === list.id} title={list.name} onClick={() => select?.(list.projectId, list.id)}>
        <WorkspaceIcon name="list" /><span>{list.name}</span><small>{counts?.get(list.id) ?? 0}</small>
      </button>
      <Actions item={{ kind: 'list', id: list.id, name: list.name, projectId: list.projectId, folder: list.folder }} organize={organize} />
      </div>)
  }
  for (const page of pages) {
    const path = pagePath(page.id)
    append(page.folder, active === path,
      <div className="item-row" key={path}>
      <a href={'#' + path} title={page.title} aria-current={active === path ? 'page' : undefined}>
        <WorkspaceIcon name={page.kind === 'note' ? 'pencil' : 'page'} /><span>{page.title}</span>
      </a>
      <Actions item={{ kind: 'page', id: page.id, name: page.title, projectId, folder: page.folder }} organize={organize} />
      </div>)
  }
  for (const file of files ?? []) {
    append(file.folder, false, <div className="item-row" key={'file-' + file.id}>
      <button className="workspace-project-choice" type="button" title={file.name} onClick={() => openFile?.(file)}>
        <WorkspaceIcon name="clip" /><span>{file.name}</span>
      </button>
    </div>)
  }
  function render(branch: Branch): ReactNode {
    return <div className="page-tree">
      {Array.from(branch.folders, ([name, child]) => (
        <div className="folder-row" key={name}>
          <details open={expanded || child.current || undefined}>
            <summary title={child.path}><WorkspaceIcon name="chevron" /><WorkspaceIcon name="folder" /><span>{name}</span></summary>
            {render(child)}
          </details>
          <Actions item={{ kind: 'folder', projectId, folder: child.path }} organize={organize} />
        </div>
      ))}
      {branch.items}
    </div>
  }
  return render(root)
}
