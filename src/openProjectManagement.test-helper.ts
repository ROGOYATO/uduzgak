import { fireEvent, screen, within } from '@testing-library/react'

export async function openProjectManagement(name: string) {
  const section = screen.getByRole('heading', { name }).closest('section')
  if (!section) {throw new Error('Missing project section')}
  fireEvent.click(within(section).getByRole('link', { name: 'Manage project' }))
  await within(section).findByLabelText(`Name for ${name}`)
}
