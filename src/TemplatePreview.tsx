import { useState } from 'react'
import { boardStatusLabel } from './BoardStatusInteraction'
import type { ProjectTemplate, ProjectTemplateTask } from './domain/project-template'
import type { TaskTemplate } from './domain/task-template'
import { taskPageSize } from './domain/task-view-projections'
import { TaskPager } from './TaskPager'
import { WorkspaceIcon } from './WorkspaceIcon'

type Template = TaskTemplate | ProjectTemplate

export function TemplatePreview({ template }: { template: Template }) {
  const [open, setOpen] = useState(false)
  const project = 'lists' in template
  const count = template.tasks.length
  return (
    <details className="template-preview" onToggle={event => setOpen(event.currentTarget.open)}>
      <summary aria-label={`Preview ${project ? 'project' : 'task'} template ${template.name}`}>
        <WorkspaceIcon name="chevron" />
        <span>Preview</span>
        {count} {count === 1 ? 'task' : 'tasks'}
        {project && ` · ${template.lists.length} ${template.lists.length === 1 ? 'list' : 'lists'}`}
      </summary>
      {open && <TemplateContents template={template} />}
    </details>
  )
}

function TemplateContents({ template }: { template: Template }) {
  const [page, setPage] = useState(1)
  const tasks: Array<ProjectTemplateTask> = template.tasks
  const titles = new Map(tasks.map(task => [task.key, task.title]))
  const lists = new Map('lists' in template ? template.lists.map(list => [list.key, list.name]) : [])
  const pageCount = Math.ceil(tasks.length / taskPageSize)
  return (
    <div className="template-contents">
      {'projectDescription' in template && <p>{template.projectDescription}</p>}
      {lists.size > 0 && <p>Lists · {Array.from(lists.values()).join(', ')}</p>}
      {tasks.length === 0 && <p>No tasks in this template.</p>}
      {pageCount > 1 && <TaskPager label={`Preview page for ${template.name}`} count={tasks.length}
        page={page} pageCount={pageCount} onChange={setPage} />}
      <ul>
        {tasks.slice((page - 1) * taskPageSize, page * taskPageSize).map(task => (
          <li key={task.key}>
            {task.parentTaskKey && <small>Subtask of {titles.get(task.parentTaskKey)}</small>}
            <strong>{task.title}</strong>
            <small>{[task.listKey && lists.get(task.listKey), boardStatusLabel(task.status),
              `${task.priority} priority`, task.estimateMinutes !== undefined && `${task.estimateMinutes} min`].filter(Boolean).join(' · ')}</small>
            {task.description && <p>{task.description}</p>}
            {task.checklist?.map((item, index) => (
              <span key={index}><input type="checkbox" checked={item.completed} readOnly disabled aria-label={item.text} />{item.text}</span>
            ))}
          </li>
        ))}
      </ul>
    </div>
  )
}
