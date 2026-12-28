import { TaskChoices } from './TaskChoices'
import { useState } from 'react'
import { selectValue } from './select-value'

import { CollectionHeader } from './CollectionHeader'
import { CollectionItemHeading } from './CollectionItemHeading'

import type { Goal, GoalTargetType } from './domain/goal'
import { summarizeGoalProgress } from './domain/goal-progress'
import type { WorkspaceState } from './domain/workspace'

export interface GoalPanelProps {
  state: WorkspaceState
  onAddGoal: (
    name: string,
    input: {
      description?: string
      targetType: GoalTargetType
      targetValue: number
      currentValue: number
    },
  ) => void | boolean
  onRenameGoal: (goalId: string, name: string) => void
  onChangeGoalDescription: (goalId: string, description: string | null) => void
  onChangeGoalTargetType: (goalId: string, targetType: GoalTargetType) => void
  onChangeGoalValues: (goalId: string, targetValue: number, currentValue: number) => void
  onLinkGoalTask: (goalId: string, taskId: string) => void
  onUnlinkGoalTask: (goalId: string, taskId: string) => void
  onDeleteGoal: (goalId: string) => void
}

function GoalEditor({
  goal,
  onRename,
  onDescriptionChange,
  onTargetTypeChange,
  onValuesChange,
  state,
  onLinkTask,
  onUnlinkTask,
  onDelete,
}: {
  goal: Goal
  state: WorkspaceState
  onRename: (name: string) => void
  onDescriptionChange: (description: string | null) => void
  onTargetTypeChange: (targetType: GoalTargetType) => void
  onValuesChange: (targetValue: number, currentValue: number) => void
  onLinkTask: (taskId: string) => void
  onUnlinkTask: (taskId: string) => void
  onDelete: () => void
}) {
  const [name, setName] = useState(goal.name)
  const [description, setDescription] = useState(goal.description ?? '')
  const [targetValue, setTargetValue] = useState(String(goal.targetValue))
  const [currentValue, setCurrentValue] = useState(String(goal.currentValue))
  const [expanded, setExpanded] = useState(false)
  const linkedIds = new Set(goal.linkedTaskIds)
  const progress = summarizeGoalProgress(goal, state.tasks)

  return (
    <article>
      <CollectionItemHeading kind="goal" name={goal.name}
        badge={goal.targetType === 'manual' ? 'Manual' : 'Linked tasks'}
        expanded={expanded} onToggle={() => setExpanded(!expanded)} />
      {goal.description && <p className="goal-summary">{goal.description}</p>}
      <div className="goal-progress">
        <progress aria-label={goal.name} max={100} value={progress.percent} />
        {goal.targetType === 'linkedTasks'
          ? <p>Linked Tasks: {progress.currentValue} of {progress.targetValue} done</p>
          : <p>Progress: {progress.currentValue} / {progress.targetValue} ({Number(progress.percent.toFixed(1))}%)</p>}
      </div>
      {expanded && <div className="collection-editor">
      <form
        onSubmit={(event) => {
          event.preventDefault()
          onRename(name)
        }}
      >
        <label htmlFor={`goal-name-${goal.id}`}>Goal name <span className="sr">for {goal.name}</span></label>
        <input
          id={`goal-name-${goal.id}`}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <button type="submit">Rename <span className="sr">{goal.name}</span></button>
      </form>

      <form
        onSubmit={(event) => {
          event.preventDefault()
          onDescriptionChange(description)
        }}
      >
        <label htmlFor={`goal-description-${goal.id}`}>
          Goal description <span className="sr">for {goal.name}</span>
        </label>
        <input
          id={`goal-description-${goal.id}`}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
        <button type="submit">Save description <span className="sr">for {goal.name}</span></button>
      </form>

      <label htmlFor={`goal-target-type-${goal.id}`}>Target type <span className="sr">for {goal.name}</span></label>
      <select
        id={`goal-target-type-${goal.id}`}
        value={goal.targetType}
        onChange={(event) =>
          selectValue(event.target.value, ['manual', 'linkedTasks'] as const, onTargetTypeChange)
        }
      >
        <option value="manual">Manual</option>
        <option value="linkedTasks">Linked Tasks</option>
      </select>

      {goal.targetType === 'manual' ? (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            onValuesChange(Number(targetValue), Number(currentValue))
          }}
        >
          <label htmlFor={`goal-target-value-${goal.id}`}>
            Target value <span className="sr">for {goal.name}</span>
          </label>
          <input
            id={`goal-target-value-${goal.id}`}
            type="number"
            min="0"
            value={targetValue}
            onChange={(event) => setTargetValue(event.target.value)}
          />
          <label htmlFor={`goal-current-value-${goal.id}`}>
            Current value <span className="sr">for {goal.name}</span>
          </label>
          <input
            id={`goal-current-value-${goal.id}`}
            type="number"
            min="0"
            value={currentValue}
            onChange={(event) => setCurrentValue(event.target.value)}
          />
          <button type="submit">Save values <span className="sr">for {goal.name}</span></button>
        </form>
      ) : null}

      {goal.targetType === 'linkedTasks' && (
        <fieldset className="goal-links">
          <legend>Linked Tasks <span className="sr">for {goal.name}</span></legend>
          {state.tasks.length === 0 && <p>No Tasks</p>}
          <TaskChoices tasks={state.tasks} searchLabel={`Search tasks for ${goal.name}`}>
            {options => (
              <div className="goal-link-options" key={options[0]?.id}>
                {options.map(task => (
                  <label key={task.id}>
                    <input type="checkbox" checked={linkedIds.has(task.id)}
                      onChange={event => event.target.checked ? onLinkTask(task.id) : onUnlinkTask(task.id)} />
                    Link {task.title} to {goal.name}
                  </label>
                ))}
              </div>
            )}
          </TaskChoices>
        </fieldset>
      )}

      <button type="button" onClick={onDelete}>
        Delete {goal.name}
      </button>
      </div>}
    </article>
  )
}

export function GoalPanel({
  state,
  onAddGoal,
  onRenameGoal,
  onChangeGoalDescription,
  onChangeGoalTargetType,
  onChangeGoalValues,
  onLinkGoalTask,
  onUnlinkGoalTask,
  onDeleteGoal,
}: GoalPanelProps) {
  const [name, setName] = useState('')
  const [targetType, setTargetType] = useState<GoalTargetType>('manual')
  const [targetValue, setTargetValue] = useState('1')
  const [currentValue, setCurrentValue] = useState('0')

  function addGoal() {
    if (onAddGoal(name, {
      targetType,
      targetValue: targetType === 'manual' ? Number(targetValue) : 0,
      currentValue: targetType === 'manual' ? Number(currentValue) : 0,
    }) === false) {return false}
    setName('')
    return true
  }

  return (
    <section id="workspace-goals" tabIndex={-1} aria-label="Goals">
      <a href="#workspace-dashboard" className="dashboard-return">Back to dashboard</a>
      <CollectionHeader title="Goals" headingId="goals-heading" icon="workspace-goals"
        count={state.goals?.length ?? 0} action="New goal" onCreate={addGoal}
        hint="Choose how to measure progress."
        starters={[
          { title: 'Track a number', description: 'Set a target and update your progress manually.', prepare: () => setTargetType('manual') },
          { title: 'Track linked tasks', description: 'Count completed tasks automatically.', prepare: () => setTargetType('linkedTasks') },
        ]}>
        <label htmlFor="new-goal-name">New Goal name</label>
        <input
          id="new-goal-name" autoFocus placeholder="e.g. Launch readiness"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <label htmlFor="new-goal-target-type">New Goal target type</label>
        <select
          id="new-goal-target-type"
          value={targetType}
          onChange={(event) => selectValue(event.target.value, ['manual', 'linkedTasks'] as const, setTargetType)}
        >
          <option value="manual">Manual</option>
          <option value="linkedTasks">Linked Tasks</option>
        </select>
        {targetType === 'manual' && <>
        <label htmlFor="new-goal-target-value">New Goal target value</label>
        <input
          id="new-goal-target-value"
          type="number"
          min="0"
          value={targetValue}
          onChange={(event) => setTargetValue(event.target.value)}
        />
        <label htmlFor="new-goal-current-value">New Goal current value</label>
        <input
          id="new-goal-current-value"
          type="number"
          min="0"
          value={currentValue}
          onChange={(event) => setCurrentValue(event.target.value)}
        />
        </>}
        <button type="submit" disabled={!name.trim()}>Add Goal</button>
        <p className="creation-help">{targetType === 'linkedTasks'
          ? 'After saving, open the goal and select the tasks that count toward it.'
          : 'Enter a target and the amount already completed.'}</p>
      </CollectionHeader>
      {(state.goals ?? []).map((goal) => (
        <GoalEditor
          key={goal.id}
          goal={goal}
          state={state}
          onRename={(nextName) => onRenameGoal(goal.id, nextName)}
          onDescriptionChange={(description) =>
            onChangeGoalDescription(goal.id, description)
          }
          onTargetTypeChange={(nextTargetType) =>
            onChangeGoalTargetType(goal.id, nextTargetType)
          }
          onValuesChange={(nextTargetValue, nextCurrentValue) =>
            onChangeGoalValues(goal.id, nextTargetValue, nextCurrentValue)
          }
          onLinkTask={(taskId) => onLinkGoalTask(goal.id, taskId)}
          onUnlinkTask={(taskId) => onUnlinkGoalTask(goal.id, taskId)}
          onDelete={() => onDeleteGoal(goal.id)}
        />
      ))}
    </section>
  )
}
