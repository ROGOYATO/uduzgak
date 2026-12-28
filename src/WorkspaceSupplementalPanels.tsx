import { DashboardPanel } from './DashboardPanel'
import { GoalPanel } from './GoalPanel'
import type { WorkspaceCommands } from './application/workspace-commands'
import type { DashboardViewModel } from './domain/dashboard'
import type { WorkspaceState } from './domain/workspace'

export interface WorkspaceSupplementalPanelsProps {
  state: WorkspaceState
  dashboard: DashboardViewModel
  reportDate: string
  commands: WorkspaceCommands
  runAction: <T>(action: () => T) => boolean
}

/** Supplementary local workspace editors share the guarded command boundary. */
export function WorkspaceSupplementalPanels({
  state, dashboard, reportDate, commands, runAction,
}: WorkspaceSupplementalPanelsProps) {
  return (
    <>
      <DashboardPanel dashboard={dashboard} source={{
        state, reportDate,
        changeStatus: (id, status) => runAction(() => commands.changeTaskStatus(id, status)),
      }} />
      <GoalPanel
        state={state}
        onAddGoal={(name, input) => runAction(() => commands.addGoal(name, input))}
        onRenameGoal={(goalId, name) => runAction(() => commands.renameGoal(goalId, name))}
        onChangeGoalDescription={(goalId, description) => runAction(() => commands.changeGoalDescription(goalId, description))}
        onChangeGoalTargetType={(goalId, targetType) => runAction(() => commands.changeGoalTargetType(goalId, targetType))}
        onChangeGoalValues={(goalId, targetValue, currentValue) => runAction(() => commands.changeGoalValues(goalId, targetValue, currentValue))}
        onLinkGoalTask={(goalId, taskId) => runAction(() => commands.linkGoalTask(goalId, taskId))}
        onUnlinkGoalTask={(goalId, taskId) => runAction(() => commands.unlinkGoalTask(goalId, taskId))}
        onDeleteGoal={(goalId) => runAction(() => commands.deleteGoal(goalId))}
      />
    </>
  )
}
