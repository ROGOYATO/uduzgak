import { useState } from 'react'
import { WorkspaceIcon } from './WorkspaceIcon'
import { CustomFieldDefinitions } from './CustomFieldDefinitions'
import type { CustomFieldDefinitionCommands } from './CustomFieldDefinitions'
import { commitMetadata, MetadataNameEditor } from './MetadataNameEditor'
import type { MetadataError } from './MetadataNameEditor'
import type { WorkspaceState } from './domain/workspace'

export interface WorkspaceMetadataCommands extends CustomFieldDefinitionCommands {
  onCreateTag?: (name: string) => void | boolean
  onRenameTag?: (tagId: string, name: string) => void | boolean
  onDeleteTag?: (tagId: string) => void | boolean
}

interface NamedEntry { id: string; name: string }
type NameCollectionCommands = {
  create?: (name: string) => void | boolean
  rename?: (id: string, name: string) => void | boolean
  remove?: (id: string) => void | boolean
}
const collectionLabels = {
  tag: { title: 'Tags', singular: 'Tag', empty: 'No tags yet.', hint: 'Label tasks across lists and filter them by tag.' },
}

function NamedCollection({ kind, entries, create, rename, remove, setError }: NameCollectionCommands & {
  kind: keyof typeof collectionLabels
  entries: ReadonlyArray<NamedEntry>
  setError: MetadataError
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
          return (
            <li key={entry.id}>
              <span>{entry.name}</span>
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
  customFields: NonNullable<WorkspaceState['customFields']>
  tags: NonNullable<WorkspaceState['tags']>
  setError: MetadataError
  clearTaskFieldDrafts: (fieldId: string) => void
}

export function WorkspaceMetadataPanels({
  customFields, tags, setError, clearTaskFieldDrafts,
  onCreateTag, onRenameTag, onDeleteTag,
  ...customFieldCommands
}: WorkspaceMetadataPanelsProps) {
  const sections = [
    { id: 'fields', title: 'Custom fields', icon: 'table', count: customFields.length, available: customFieldCommands.onCreateCustomField },
    { id: 'tag', title: 'Tags', icon: 'tag', count: tags.length, available: onCreateTag },
  ] as const
  const [selected, setSelected] = useState<typeof sections[number]['id']>('fields')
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
      <div hidden={current?.id !== 'fields'}>
        <CustomFieldDefinitions fields={customFields} setError={setError} clearTaskFieldDrafts={clearTaskFieldDrafts}
          {...customFieldCommands} />
      </div>
      <div hidden={current?.id !== 'tag'}>
        <NamedCollection kind="tag" entries={tags} create={onCreateTag} rename={onRenameTag}
          remove={onDeleteTag} setError={setError} />
      </div>
    </div>
  )
}
