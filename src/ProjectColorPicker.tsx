import { defaultProjectColor, isProjectColor, projectColors } from './domain/project-color'
import type { ProjectColor } from './domain/project-color'
import { WorkspaceIcon } from './WorkspaceIcon'

export function ProjectColorPicker({ id, color, onChange }: {
  id: string
  color?: ProjectColor
  onChange: (color?: ProjectColor) => void
}) {
  const selected = color ?? defaultProjectColor(id)
  return (
    <fieldset className="color-picker">
      <legend>Project color</legend>
      {Object.keys(projectColors).filter(isProjectColor).map(name => (
        <button key={name} type="button" aria-label={name} aria-pressed={selected === name}
          title={name} style={{ backgroundColor: projectColors[name] }} onClick={() => onChange(name)}>
          {selected === name && <WorkspaceIcon name="check" />}
        </button>
      ))}
      {color && <button type="button" onClick={() => onChange()}>Reset color</button>}
    </fieldset>
  )
}
