import type { Task, TaskAttachmentInput } from './domain/task'
import { errorMessage } from './workspace-ui-error'

export interface TaskAttachmentCommands {
  onAddTaskAttachment?: (taskId: string, input: TaskAttachmentInput) => void | boolean
  onDeleteTaskAttachment?: (taskId: string, attachmentId: string) => void | boolean
}

interface TaskAttachmentProps extends TaskAttachmentCommands {
  task: Task
  reportError: (message: string | null) => void
}

export function TaskAttachments({ task, onAddTaskAttachment, onDeleteTaskAttachment, reportError }: TaskAttachmentProps) {
  if (!onAddTaskAttachment || !onDeleteTaskAttachment) {return null}
  return (
    <>
      <label htmlFor={`task-attachment-${task.id}`}>
        Add attachment<span className="sr"> for {task.title}</span>
      </label>
      <p className="task-attachment-note" id={`task-attachment-note-${task.id}`}>Attachment metadata only. File content is not stored.</p>
      <input
        aria-describedby={`task-attachment-note-${task.id}`}
        id={`task-attachment-${task.id}`}
        type="file"
        onChange={(event) => {
          const input = event.currentTarget
          const file = input.files?.[0]

          if (!file) {
            return
          }

          try {
            const attachment: TaskAttachmentInput = {
              name: file.name, sizeBytes: file.size,
            }
            if (file.type) {attachment.mediaType = file.type}
            if (onAddTaskAttachment(task.id, attachment) === false) {return}
            input.value = ''
            reportError(null)
          } catch (error_) {
            reportError(errorMessage(error_))
          }
        }}
      />
      {task.attachments?.length ? (
        <ul aria-label={`Attachments for ${task.title}`}>
          {task.attachments.map((attachment) => (
            <li key={attachment.id}>
              <span>{attachment.name}</span>{' '}
              <span>{attachment.sizeBytes} bytes</span>
              {attachment.mediaType ? (
                <> <span>{attachment.mediaType}</span></>
              ) : null}
              <button
                type="button"
                aria-label={`Delete attachment ${attachment.name} from ${task.title}`}
                onClick={() => {
                  try {
                    if (onDeleteTaskAttachment(
                      task.id,
                      attachment.id,
                    ) === false) {return}
                    reportError(null)
                  } catch (error_) {
                    reportError(errorMessage(error_))
                  }
                }}
              >
                Delete attachment
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  )
}
