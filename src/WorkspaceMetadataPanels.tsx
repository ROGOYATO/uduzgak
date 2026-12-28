import type { ReactElement } from 'react'
import { useState } from 'react'
import { WorkspaceIcon } from './WorkspaceIcon'
import { CustomFieldDefinitions } from './CustomFieldDefinitions'
import type { CustomFieldDefinitionCommands } from './CustomFieldDefinitions'
import { commitMetadata, MetadataNameEditor } from './MetadataNameEditor'
import type { MetadataError } from './MetadataNameEditor'
import type { MoveDirection } from './domain/manual-order'
import type { WorkspaceState } from './domain/workspace'

export interface WorkspaceMetadataCommands extends CustomFieldDefinitionCommands {
  onCreatePerson?: (name: string) => void | boolean
  onRenamePerson?: (personId: string, name: string) => void | boolean
  onDeletePerson?: (personId: string) => void | boolean
  onCreateTag?: (name: string) => void | boolean
  onRenameTag?: (tagId: string, name: string) => void | boolean
  onDeleteTag?: (tagId: string) => void | boolean
  onCreateArea?: (name: string) => void | boolean
  onRenameArea?: (areaId: string, name: string) => void | boolean
  onDeleteArea?: (areaId: string) => void | boolean
  onMoveArea?: (areaId: string, direction: MoveDirection) => void | boolean
}

interface NamedEntry { id: string; name: string }
type NameCollectionCommands = {
  create?: (name: string) => void | boolean
  rename?: (id: string, name: string) => void | boolean
  remove?: (id: string) => void | boolean
  move?: (id: string, direction: MoveDirection) => void | boolean
}
const collectionLabels = {
  area: { title: 'Areas', singular: 'Area', empty: 'No areas yet.', hint: 'Group related projects in the sidebar.' },
  person: { title: 'People', singular: 'Person', empty: 'No people yet.', hint: 'Assign tasks to local names. Adding someone here does not send an invitation.' },
  tag: { title: 'Tags', singular: 'Tag', empty: 'No tags yet.', hint: 'Label tasks across projects and filter them by tag.' },
}

function NamedCollection({ kind, entries, create, rename, remove, move, projectCounts, setError }: NameCollectionCommands & {
  kind: keyof typeof collectionLabels
  entries: ReadonlyArray<NamedEntry>
  setError: MetadataError
  projectCounts?: ReadonlyMap<string, number>
}) {
  if (!create) {return null}
  const { title, singular, empty, hint } = collectionLabels[kind]
  return (
    <section id={`setup-${kind}`} tabIndex={-1} className="named-collection">
      <h2>{title}</h2>
      <p>{hint}</p>
      <MetadataNameEditor id={`${kind}-name`} label={`${singular} name`} button={`Add ${kind}`}
        submit={create} setError={setError} />
      {entries.length === 0 ? <p>{empty}</p> : (
        <ul>{entries.map(entry => {
          const count = projectCounts?.get(entry.id) ?? 0
          return (
            <li key={entry.id}>
              <span>{entry.name}{projectCounts && ` (${count} ${count === 1 ? 'project' : 'projects'})`}</span>
              {move && <>
                <button type="button" onClick={() => { commitMetadata(() => move(entry.id, 'up'), setError) }} aria-label={`Move ${kind} ${entry.name} up`}>↑</button>
                <button type="button" onClick={() => { commitMetadata(() => move(entry.id, 'down'), setError) }} aria-label={`Move ${kind} ${entry.name} down`}>↓</button>
              </>}
              {rename && <details className="metadata-rename">
                <summary aria-label={`Rename ${kind} ${entry.name}`} title="Rename"><WorkspaceIcon name="pencil" /></summary>
                <MetadataNameEditor id={`${kind}-edit-${entry.id}`} label={`Name for ${kind} ${entry.name}`}
                button={`Save ${kind} name for ${entry.name}`} value={entry.name}
                submit={name => rename(entry.id, name)} setError={setError} />
              </details>}
              {remove && <button type="button" onClick={() => {
                commitMetadata(() => remove(entry.id), setError)
              }} aria-label={`Delete ${kind} ${entry.name}`} title="Delete"><WorkspaceIcon name="trash" /></button>}
            </li>
          )
        })}</ul>
      )}
    </section>
  )
}

interface WorkspaceMetadataPanelsProps extends WorkspaceMetadataCommands {
  automationSettings?: ReactElement
  automationCount: number
  areas: NonNullable<WorkspaceState['areas']>
  activeProjects: WorkspaceState['projects']
  customFields: NonNullable<WorkspaceState['customFields']>
  people: NonNullable<WorkspaceState['people']>
  tags: NonNullable<WorkspaceState['tags']>
  setError: MetadataError
  clearTaskFieldDrafts: (fieldId: string) => void
}

export function WorkspaceMetadataPanels({
  automationSettings, automationCount, areas, activeProjects, customFields, people, tags, setError, clearTaskFieldDrafts,
  onCreateArea, onRenameArea, onDeleteArea, onMoveArea,
  onCreatePerson, onRenamePerson, onDeletePerson,
  onCreateTag, onRenameTag, onDeleteTag,
  ...customFieldCommands
}: WorkspaceMetadataPanelsProps) {
  const projectCounts = new Map<string, number>()
  for (const project of activeProjects) {
    if (project.areaId !== undefined) {projectCounts.set(project.areaId, (projectCounts.get(project.areaId) ?? 0) + 1)}
  }
  const sections = [
    { id: 'area', title: 'Areas', icon: 'folder', count: areas.length, available: onCreateArea },
    { id: 'fields', title: 'Custom fields', icon: 'table', count: customFields.length, available: customFieldCommands.onCreateCustomField },
    { id: 'person', title: 'People', icon: 'people', count: people.length, available: onCreatePerson },
    { id: 'tag', title: 'Tags', icon: 'tag', count: tags.length, available: onCreateTag },
    { id: 'automations', title: 'Automations', icon: 'workspace-automations', count: automationCount, available: automationSettings },
  ] as const
  const [selected, setSelected] = useState<typeof sections[number]['id']>('area')
  const available = sections.filter(section => section.available)
  const current = available.find(section => section.id === selected) ?? available[0]

  return (
    <div className="settings-layout">
      <nav className="settings-jump" aria-label="Settings sections">
        {available.map(({ id, title, icon, count }) => (
          <button key={id} type="button" aria-controls={`setup-${id}`} aria-pressed={current?.id === id}
            onClick={() => setSelected(id)}>
            <WorkspaceIcon name={icon} />{title}<small aria-hidden="true">{count}</small>
          </button>
        ))}
      </nav>
      <div hidden={current?.id !== 'area'}>
        <NamedCollection kind="area" entries={areas} create={onCreateArea} rename={onRenameArea}
          remove={onDeleteArea} move={onMoveArea} projectCounts={projectCounts} setError={setError} />
      </div>
      <div hidden={current?.id !== 'fields'}>
        <CustomFieldDefinitions fields={customFields} setError={setError} clearTaskFieldDrafts={clearTaskFieldDrafts}
          {...customFieldCommands} />
      </div>
      <div hidden={current?.id !== 'person'}>
        <NamedCollection kind="person" entries={people} create={onCreatePerson} rename={onRenamePerson}
          remove={onDeletePerson} setError={setError} />
      </div>
      <div hidden={current?.id !== 'tag'}>
        <NamedCollection kind="tag" entries={tags} create={onCreateTag} rename={onRenameTag}
          remove={onDeleteTag} setError={setError} />
      </div>
      {automationSettings && <div id="setup-automations" hidden={current?.id !== 'automations'}>
        {automationSettings}
      </div>}
    </div>
  )
}
