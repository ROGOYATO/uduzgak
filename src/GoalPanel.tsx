import { useState } from 'react'
import { selectValue } from './select-value'

import type { FormEvent } from 'react'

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
  const progress = summarizeGoalProgress(goal, state.tasks)

  return (
    <article>
      <h3>{goal.name}</h3>
      <progress aria-label={goal.name} max={100} value={progress.percent} />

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

      <p>
        Progress: {progress.currentValue} / {progress.targetValue} ({progress.percent}%)
      </p>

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

      {goal.targetType === 'linkedTasks' ? (
        <>
          <p>Linked Tasks: {progress.currentValue} of {progress.targetValue} done</p>
          <fieldset>
            <legend>Linked Tasks <span className="sr">for {goal.name}</span></legend>
            {state.tasks.length === 0 ? <p>No Tasks</p> : null}
            {state.tasks.map((task) => {
              const linked = (goal.linkedTaskIds ?? []).includes(task.id)
              return (
                <label key={task.id}>
                  <input
                    type="checkbox"
                    checked={linked}
                    onChange={(event) =>
                      event.target.checked
                        ? onLinkTask(task.id)
                        : onUnlinkTask(task.id)
                    }
                  />
                  Link {task.title} to {goal.name}
                </label>
              )
            })}
          </fieldset>
        </>
      ) : null}

      <button type="button" onClick={onDelete}>
        Delete {goal.name}
      </button>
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

  function addGoal(event: FormEvent) {
    event.preventDefault()
    if (onAddGoal(name, {
      targetType,
      targetValue: Number(targetValue),
      currentValue: Number(currentValue),
    }) === false) {return}
    setName('')
  }

  return (
    <section id="workspace-goals" tabIndex={-1} aria-label="Goals">
      <h2>Goals</h2>
      <form className="creation-form" onSubmit={addGoal}>
        <label htmlFor="new-goal-name">New Goal name</label>
        <input
          id="new-goal-name"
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
        <button type="submit">Add Goal</button>
      </form>

      {!state.goals?.length ? <p>Add a goal to track a number or the tasks you complete.</p> : null}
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
