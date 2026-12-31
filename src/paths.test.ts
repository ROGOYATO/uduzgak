import { expect, it } from 'vitest'
import { hrefOf, pathOf } from './paths'

it('turns every path into an address and back', () => {
  for (const path of ['', 'K7F2-M9QX/Robot project/Tasks.list', 'K7F2-M9QX/@bob/50% #1.md', 'R4T8-K2M9/Shared/Çay & süt.note', 'My folders.folders']) {
    expect(pathOf(hrefOf(path, 'K7F2-M9QX'), 'K7F2-M9QX')).toBe(path)
  }
  expect(hrefOf('K7F2-M9QX/Tasks.list', 'K7F2-M9QX')).toBe('#/Tasks.list')
  expect(hrefOf('R4T8-K2M9/Tasks.list', 'K7F2-M9QX')).toBe('#/@R4T8-K2M9/Tasks.list')
  expect(hrefOf('R4T8-K2M9', 'K7F2-M9QX')).toBe('#/')
  expect(pathOf('#/%E0%A4%A', 'K7F2-M9QX')).toBe('')
})
