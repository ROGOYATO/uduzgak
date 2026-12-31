import { sign, verify } from 'node:crypto'

const lifetime = 10 * 60_000
const clockError = 60_000

/** Says who someone is to one server, for a few minutes. Another server refuses it. */
export function signPass(privateKey, { user, server }) {
  const body = Buffer.from(JSON.stringify({ user, server, expires: Date.now() + lifetime })).toString('base64url')
  return body + '.' + sign(null, Buffer.from(body), privateKey).toString('base64url')
}

export function readPass(publicKey, pass) {
  const [body, signature, ...rest] = typeof pass === 'string' ? pass.split('.') : []
  if (!signature || rest.length || !verify(null, Buffer.from(body), publicKey, Buffer.from(signature, 'base64url'))) {return}
  const { user, server, expires } = JSON.parse(Buffer.from(body, 'base64url').toString())
  return expires + clockError > Date.now() ? { user, server } : undefined
}
