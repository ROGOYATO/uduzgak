import { expect, it } from 'vitest'
import { newId, readId } from './ids.mjs'

it('reads an ID however someone types it, or from a link', () => {
  const id = newId()
  for (const text of [id, ' ' + id.toLowerCase() + ' ', id.replace('-', ''), 'https://app.example/#join=' + id]) {expect(readId(text)).toBe(id)}
  expect(readId('ro1i-k2m9')).toBe('R011-K2M9')
  for (const text of ['', 'R4T8', 'R4T8-K2MU', '../../etc', undefined]) {expect(readId(text)).toBeUndefined()}
})
