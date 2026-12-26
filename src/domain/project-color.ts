export const projectColors = {
  Violet: '#8468ee', Teal: '#13ac95', Orange: '#ed8955', Blue: '#4188ee',
  Rose: '#e45986', Lime: '#85ad32', Gold: '#d89b18', Slate: '#838ba2',
}

export type ProjectColor = keyof typeof projectColors

export function isProjectColor(value: unknown): value is ProjectColor {
  return typeof value === 'string' && Object.hasOwn(projectColors, value)
}

const names = Object.keys(projectColors).filter(isProjectColor)

export function defaultProjectColor(id: string): ProjectColor {
  let hash = 0
  for (const letter of id) {hash = (hash * 31 + letter.charCodeAt(0)) >>> 0}
  return names[hash % names.length]
}

export function projectColorValue(id: string, preferences?: Record<string, ProjectColor>) {
  const choice = preferences?.[id]
  return projectColors[isProjectColor(choice) ? choice : defaultProjectColor(id)]
}
