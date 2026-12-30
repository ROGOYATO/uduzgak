import { expect, it } from 'vitest'
import { archiveProject, createProject, moveProjectToArea, renameProject, restoreProject, setProjectDescription } from './project'

const input = { id: 'project-1', name: '  Robotics Research  ', now: '2026-09-03T00:00:00.000Z' }

it('normalizes project names, rejects blank names and leaves the previous project unchanged', () => {
  const project = createProject(input)
  expect(project).toEqual({ id: input.id, name: 'Robotics Research', createdAt: input.now })
  expect(renameProject(project, '  Autonomy Lab  ').name).toBe('Autonomy Lab')
  expect(project.name).toBe('Robotics Research')
  expect(() => createProject({ ...input, name: '   ' })).toThrow('List name is required')
  expect(() => renameProject(project, '   ')).toThrow('List name is required')
})

it('edits optional metadata and archives/restores without mutating the source', () => {
  const project = createProject(input)
  const described = setProjectDescription(project, '  Camera-guided experiments.  ')
  expect(described.description).toBe('Camera-guided experiments.')
  expect(setProjectDescription(described, null)).toEqual(project)
  expect(setProjectDescription(described, '   ')).toEqual(project)
  const assigned = moveProjectToArea(project, '  area-1  ')
  expect(assigned.areaId).toBe('area-1')
  expect(moveProjectToArea(assigned, null)).toEqual(project)
  const archivedAt = '2026-09-04T19:31:00.000Z'
  const archived = archiveProject(project, archivedAt)
  expect(archived).toEqual({ ...project, archivedAt })
  expect(restoreProject(archived)).toEqual(project)
  expect(project).toEqual(createProject(input))
})
