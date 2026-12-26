import { useState } from 'react'
import { commitMetadata, MetadataNameEditor } from './MetadataNameEditor'
import type { MetadataError } from './MetadataNameEditor'
import type { CustomFieldDefinition, CustomFieldFormula, CustomFieldFormulaOperator, CustomFieldType } from './domain/custom-field'

export interface CustomFieldDefinitionCommands {
  onCreateCustomField?: (name: string, type: CustomFieldType) => void | boolean
  onRenameCustomField?: (fieldId: string, name: string) => void | boolean
  onChangeCustomFieldType?: (fieldId: string, nextType: CustomFieldType) => void | boolean
  onDeleteCustomField?: (fieldId: string) => void | boolean
  onConfigureCustomFieldFormula?: (fieldId: string, formula: CustomFieldFormula | null) => void | boolean
  onAddCustomFieldOption?: (fieldId: string, name: string) => void | boolean
  onRenameCustomFieldOption?: (fieldId: string, optionId: string, name: string) => void | boolean
  onDeleteCustomFieldOption?: (fieldId: string, optionId: string) => void | boolean
}

const fieldTypes: ReadonlyArray<readonly [CustomFieldType, string]> = [
  ['text', 'Text'], ['number', 'Number'], ['checkbox', 'Checkbox'],
  ['select', 'Select'], ['date', 'Date'], ['formula', 'Formula'],
]
const operators: ReadonlyArray<CustomFieldFormulaOperator> = ['+', '-', '*', '/']

function FieldTypeSelect({ id, value, change }: {
  id: string
  value: CustomFieldType
  change: (value: CustomFieldType) => void
}) {
  return (
    <select id={id} value={value} onChange={event => {
      const next = fieldTypes.find(([type]) => type === event.target.value)
      if (next) {change(next[0])}
    }}>
      {fieldTypes.map(([type, label]) => <option key={type} value={type}>{label}</option>)}
    </select>
  )
}

function SelectOptions({ field, commands, setError }: {
  field: CustomFieldDefinition
  commands: CustomFieldDefinitionCommands
  setError: MetadataError
}) {
  const { onAddCustomFieldOption, onRenameCustomFieldOption, onDeleteCustomFieldOption } = commands
  const options = field.options ?? []
  return (
    <>
      {onAddCustomFieldOption && <MetadataNameEditor
        id={`custom-field-option-new-${field.id}`}
        label={`Option name for custom field ${field.name}`}
        button={`Add option to ${field.name}`}
        submit={name => onAddCustomFieldOption(field.id, name)} setError={setError}
      />}
      {options.length === 0 ? <p>No options yet.</p> : (
        <ul>{options.map(option => (
          <li key={option.id}>
            <span>{option.name}</span>
            {onRenameCustomFieldOption && <MetadataNameEditor
              id={`custom-field-option-edit-${field.id}-${option.id}`}
              label={`Name for option ${option.name} in custom field ${field.name}`}
              button={`Save option name ${option.name} in ${field.name}`}
              value={option.name} submit={name => onRenameCustomFieldOption(field.id, option.id, name)}
              setError={setError}
            />}
            {onDeleteCustomFieldOption && <button type="button" onClick={() => {
              commitMetadata(() => onDeleteCustomFieldOption(field.id, option.id), setError)
            }}>Delete option {option.name} from {field.name}</button>}
          </li>
        ))}</ul>
      )}
    </>
  )
}

const emptyFormula: CustomFieldFormula = { leftFieldId: '', operator: '+', rightFieldId: '' }

function FormulaEditor({ field, fields, configure, setError }: {
  field: CustomFieldDefinition
  fields: ReadonlyArray<CustomFieldDefinition>
  configure: NonNullable<CustomFieldDefinitionCommands['onConfigureCustomFieldFormula']>
  setError: MetadataError
}) {
  const [draft, setDraft] = useState<Partial<CustomFieldFormula>>({})
  const formula = { ...emptyFormula, ...field.formula, ...draft }
  const operands = fields.filter(candidate => candidate.id !== field.id &&
    (candidate.type === 'number' || candidate.type === 'formula'))
  const operandOptions = () => <>
    <option value="">Choose field</option>
    {operands.map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}
  </>
  return (
    <>
      <form onSubmit={event => {
        event.preventDefault()
        if (commitMetadata(() => configure(field.id, formula), setError)) {setDraft({})}
      }}>
        <label htmlFor={`formula-left-${field.id}`}>Left operand for formula {field.name}</label>
        <select id={`formula-left-${field.id}`} value={formula.leftFieldId}
          onChange={event => setDraft(current => ({ ...current, leftFieldId: event.target.value }))}>
          {operandOptions()}
        </select>
        <label htmlFor={`formula-operator-${field.id}`}>Operator for formula {field.name}</label>
        <select id={`formula-operator-${field.id}`} value={formula.operator} onChange={event => {
          const operator = operators.find(candidate => candidate === event.target.value)
          if (operator) {setDraft(current => ({ ...current, operator }))}
        }}>
          {operators.map(operator => <option key={operator} value={operator}>{operator}</option>)}
        </select>
        <label htmlFor={`formula-right-${field.id}`}>Right operand for formula {field.name}</label>
        <select id={`formula-right-${field.id}`} value={formula.rightFieldId}
          onChange={event => setDraft(current => ({ ...current, rightFieldId: event.target.value }))}>
          {operandOptions()}
        </select>
        <button type="submit">Configure formula {field.name}</button>
      </form>
      <button type="button" onClick={() => {
        if (commitMetadata(() => configure(field.id, null), setError)) {setDraft({})}
      }}>Clear formula {field.name}</button>
    </>
  )
}

function CustomFieldRow({ field, fields, commands, setError, clearTaskFieldDrafts }: {
  field: CustomFieldDefinition
  fields: ReadonlyArray<CustomFieldDefinition>
  commands: CustomFieldDefinitionCommands
  setError: MetadataError
  clearTaskFieldDrafts: (fieldId: string) => void
}) {
  const [typeDraft, setTypeDraft] = useState<CustomFieldType>()
  const nextType = typeDraft ?? field.type
  const { onRenameCustomField, onChangeCustomFieldType, onConfigureCustomFieldFormula, onDeleteCustomField } = commands
  return (
    <li>
      <details>
        <summary aria-label={`Edit custom field ${field.name}`}>{field.name} ({field.type})</summary>
        {onRenameCustomField && <MetadataNameEditor
          id={`custom-field-edit-${field.id}`} label={`Name for custom field ${field.name}`}
          button={`Save custom field name for ${field.name}`} value={field.name}
          submit={name => onRenameCustomField(field.id, name)} setError={setError}
        />}
        {onChangeCustomFieldType && <>
          <label htmlFor={`custom-field-type-migrate-${field.id}`}>Type for custom field {field.name}</label>
          <FieldTypeSelect id={`custom-field-type-migrate-${field.id}`} value={nextType} change={setTypeDraft} />
          <button type="button" disabled={nextType === field.type} onClick={() => {
            if (nextType !== field.type && commitMetadata(() => onChangeCustomFieldType(field.id, nextType), setError)) {
              setTypeDraft(undefined)
              clearTaskFieldDrafts(field.id)
            }
          }}>Change type for {field.name} and clear Task values</button>
        </>}
        {field.type === 'select' && <SelectOptions field={field} commands={commands} setError={setError} />}
        {field.type === 'formula' && onConfigureCustomFieldFormula && <FormulaEditor
          field={field} fields={fields} configure={onConfigureCustomFieldFormula} setError={setError}
        />}
        {onDeleteCustomField && <button type="button" onClick={() => {
          commitMetadata(() => onDeleteCustomField(field.id), setError)
        }}>Delete custom field {field.name}</button>}
      </details>
    </li>
  )
}

export function CustomFieldDefinitions({ fields, setError, clearTaskFieldDrafts, ...commands }: CustomFieldDefinitionCommands & {
  fields: ReadonlyArray<CustomFieldDefinition>
  setError: MetadataError
  clearTaskFieldDrafts: (fieldId: string) => void
}) {
  const [name, setName] = useState('')
  const [type, setType] = useState<CustomFieldType>('text')
  const create = commands.onCreateCustomField
  if (!create) {return null}
  return (
    <section id="setup-fields" tabIndex={-1}>
      <h2>Custom fields</h2>
      <p>Add structured task information such as a budget, date or workflow stage.</p>
      <form onSubmit={event => {
        event.preventDefault()
        if (commitMetadata(() => create(name, type), setError)) {setName('')}
      }}>
        <label htmlFor="custom-field-name">Custom field name</label>
        <input id="custom-field-name" value={name} onChange={event => setName(event.target.value)} />
        <label htmlFor="custom-field-type">Custom field type</label>
        <FieldTypeSelect id="custom-field-type" value={type} change={setType} />
        <button type="submit">Add custom field</button>
      </form>
      {fields.length === 0 ? <p>No custom fields yet.</p> : (
        <ul>{fields.map(field => <CustomFieldRow key={field.id} field={field} fields={fields}
          commands={commands} setError={setError} clearTaskFieldDrafts={clearTaskFieldDrafts} />)}</ul>
      )}
    </section>
  )
}
