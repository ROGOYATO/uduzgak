import { TemplatePreview } from './TemplatePreview'
import { WorkspaceIcon } from './WorkspaceIcon'
import { useState } from 'react'
import type { Project } from './domain/project'
import type { TaskList } from './domain/task-list'
import type { TaskTemplate } from './domain/task-template'
import type { ProjectTemplate } from './domain/project-template'
import { errorMessage } from './workspace-ui-error'

export interface WorkspaceTemplateCommands {
  onSaveProjectTemplate?: (projectId: string, name: string) => void | boolean
  onCreateProjectFromTemplate?: (templateId: string) => void | boolean
  onDeleteProjectTemplate?: (templateId: string) => void | boolean
  onSaveTaskTemplate?: (taskId: string, name: string) => void | boolean
  onCreateTaskFromTemplate?: (templateId: string, projectId: string, listId?: string) => void | boolean
  onDeleteTaskTemplate?: (templateId: string) => void | boolean
}

interface WorkspaceTemplatesProps extends WorkspaceTemplateCommands {
  taskTemplates: Array<TaskTemplate>
  projectTemplates: Array<ProjectTemplate>
  activeProjects: Array<Project>
  lists: Array<TaskList>
  setError: (message: string | null) => void
}

export function WorkspaceTemplates({
  taskTemplates, projectTemplates, activeProjects, lists,
  onCreateTaskFromTemplate, onCreateProjectFromTemplate,
  onDeleteTaskTemplate, onDeleteProjectTemplate, setError,
}: WorkspaceTemplatesProps) {
  const [taskTemplateProjects, setTaskTemplateProjects] = useState(new Map<string, string>())
  const [taskTemplateLists, setTaskTemplateLists] = useState(new Map<string, string>())
  if (!taskTemplates.length && !projectTemplates.length) {return null}
  return (
    <div className="workspace-templates">
      {taskTemplates.length > 0 ? (
        <section className="template-group">
          <h2>Task templates</h2>
          <ul>
            {taskTemplates.map((template) => {
              const selectedProjectId =
                activeProjects.find(project => project.id === taskTemplateProjects.get(template.id))?.id ?? activeProjects[0]?.id ?? ''
              const templateLists = lists.filter(
                (list) => list.projectId === selectedProjectId,
              )
              const selectedListId = templateLists.find(list => list.id === taskTemplateLists.get(template.id))?.id ?? ''

              return (
                <li key={template.id}>
                  <strong>{template.name}</strong>
                  <label htmlFor={`task-template-project-${template.id}`}>
                    Project<span className="sr"> for task template {template.name}</span>
                  </label>
                  <select
                    id={`task-template-project-${template.id}`}
                    value={selectedProjectId}
                    onChange={(event) => {
                      setTaskTemplateProjects(current => new Map(current).set(template.id, event.target.value))
                      setTaskTemplateLists(current => new Map(current).set(template.id, ''))
                    }}
                  >
                    {activeProjects.length === 0 ? (
                      <option value="">No active projects</option>
                    ) : null}
                    {activeProjects.map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.name}
                      </option>
                    ))}
                  </select>
                  <label htmlFor={`task-template-list-${template.id}`}>
                    List<span className="sr"> for task template {template.name}</span>
                  </label>
                  <select
                    id={`task-template-list-${template.id}`}
                    value={selectedListId}
                    onChange={(event) =>
                      setTaskTemplateLists(current => new Map(current).set(template.id, event.target.value))
                    }
                  >
                    <option value="">No list</option>
                    {templateLists.map((list) => (
                      <option key={list.id} value={list.id}>
                        {list.name}
                      </option>
                    ))}
                  </select>
                  <TemplatePreview template={template} />
                  <div className="template-actions">
                    {onCreateTaskFromTemplate ? (
                      <button
                        type="button" aria-label={`Create task from template ${template.name}`}
                        disabled={!selectedProjectId}
                        onClick={() => {
                          try {
                            if (onCreateTaskFromTemplate(
                              template.id,
                              selectedProjectId,
                              selectedListId || undefined,
                            ) === false) {return}
                            setError(null)
                          } catch (error_) {
                            setError(errorMessage(error_))
                          }
                        }}
                      >
                        Create task
                      </button>
                    ) : null}
                    {onDeleteTaskTemplate ? (
                      <button
                        type="button" aria-label={`Delete task template ${template.name}`}
                        onClick={() => onDeleteTaskTemplate(template.id)}
                      >
                        <WorkspaceIcon name="trash" /> Delete
                      </button>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}

      {projectTemplates.length > 0 ? (
        <section className="template-group">
          <h2>Project templates</h2>
          <ul>
            {projectTemplates.map((template) => (
              <li key={template.id}>
                <strong>{template.name}</strong>
                <TemplatePreview template={template} />
                <div className="template-actions">
                  {onCreateProjectFromTemplate ? (
                    <button
                      type="button" aria-label={`Create project from template ${template.name}`}
                      onClick={() => {
                        try {
                          if (onCreateProjectFromTemplate(template.id) === false) {return}
                          setError(null)
                        } catch (error_) {
                          setError(errorMessage(error_))
                        }
                      }}
                    >
                      Create project
                    </button>
                  ) : null}
                  {onDeleteProjectTemplate ? (
                    <button
                      type="button" aria-label={`Delete project template ${template.name}`}
                      onClick={() => onDeleteProjectTemplate(template.id)}
                    >
                      <WorkspaceIcon name="trash" /> Delete
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  )
}
