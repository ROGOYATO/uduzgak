import { TaskOpenButton } from './TaskWorkItem'
import type { TaskWorkItemCommands } from './TaskWorkItem'

export interface RowInteraction extends Pick<TaskWorkItemCommands, 'onChangeTaskDueDate'> {
  selectedTaskId?: string
  selectedTaskIds: ReadonlySet<string>
  onSelectTask: (taskId: string, selected: boolean) => void
  onOpenTask: (taskId: string) => void
}

export function TaskRowHeading({ taskId, title, interaction }: {
  taskId: string
  title: string
  interaction: RowInteraction
}) {
  return (
    <div className="task-row-heading">
      <label className="task-row-selection">
        <input type="checkbox" aria-label={`Select task ${title}`}
          checked={interaction.selectedTaskIds.has(taskId)}
          onChange={event => interaction.onSelectTask(taskId, event.target.checked)} />
      </label>
      <TaskOpenButton taskId={taskId} title={title}
        detailsOpen={interaction.selectedTaskId === taskId}
        onOpenDetails={() => interaction.onOpenTask(taskId)} />
    </div>
  )
}
