// Digits and letters that are hard to confuse when someone reads an ID out loud.
const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

/** An ID for a server or a folder, like K7F2-M9QX. It is an address, not a secret. */
export function newId() {
  const letters = Array.from(crypto.getRandomValues(new Uint8Array(8)), byte => alphabet[byte % 32]).join('')
  return letters.slice(0, 4) + '-' + letters.slice(4)
}

/** Accepts an ID the way people type it, or an invite link that ends in one. */
export function readId(text) {
  const last = typeof text === 'string' ? text.trim().split('=').at(-1) : ''
  const letters = last.toUpperCase().replaceAll(/[\s-]/g, '').replaceAll('O', '0').replaceAll(/[IL]/g, '1')
  return /^[0-9A-HJKMNP-TV-Z]{8}$/.test(letters)
    ? letters.slice(0, 4) + '-' + letters.slice(4) : undefined
}
