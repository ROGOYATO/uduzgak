import { expect, it } from 'vitest'
import { hrefOf, pathOf } from './paths'

it('turns every path into an address and back', () => {
  for (const path of ['ada', 'ada/Robot project/Tasks.list', 'ada/@bob/50% #1.md', 'bob/Shared/Çay & süt.note', 'bob']) {
    expect(pathOf(hrefOf(path, 'ada'), 'ada')).toBe(path)
  }
  expect(hrefOf('ada/Tasks.list', 'ada')).toBe('#/Tasks.list')
  expect(hrefOf('bob/Tasks.list', 'ada')).toBe('#/@bob/Tasks.list')
  expect(pathOf('', 'ada')).toBe('ada')
  expect(pathOf('#/%E0%A4%A', 'ada')).toBe('ada')
})
