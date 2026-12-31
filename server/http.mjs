/** Stops a request. The message is shown to the person, so say what to do next. */
export function reject(status, message) {
  throw Object.assign(new Error(message), { status })
}

export async function readBody(req, limit) {
  const tooLarge = () => reject(413, 'That is too large. The limit is ' + Math.floor(limit / 1024 / 1024) + ' MB.')
  if (Number(req.headers['content-length']) > limit) {tooLarge()}
  const chunks = []
  let length = 0
  for await (const chunk of req) {
    length += chunk.length
    if (length > limit) {tooLarge()}
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

export async function readJson(req, limit = 1024 * 1024) {
  // Other sites can post forms and plain text, but never JSON, without asking first.
  if (req.headers['content-type'] !== 'application/json') {reject(415, 'Expected JSON.')}
  const body = await readBody(req, limit)
  let data
  try {data = JSON.parse(body.toString())} catch {reject(400, 'Expected JSON.')}
  if (!data || typeof data !== 'object' || Array.isArray(data)) {reject(400, 'Expected a JSON object.')}
  return data
}

export function sendJson(res, data) {
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(data))
}

export async function respond(res, handler) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  try {await handler()}
  catch (error) {
    if (!error.status) {process.stderr.write('Request failed: ' + error.stack + '\n')}
    res.statusCode = error.status ?? 500
    sendJson(res, { error: error.status ? error.message : 'Something went wrong on the server. Try again.' })
  }
}

/** Behind a proxy on this computer, or one that UDUZGAK_PROXY=1 vouches for, that is the address the proxy saw. */
export function clientAddress(req) {
  const direct = req.socket.remoteAddress
  const seen = req.headers['x-forwarded-for']?.split(',').at(-1).trim()
  const trusted = process.env.UDUZGAK_PROXY === '1' || ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(direct)
  return seen && trusted ? seen : direct
}

/** True only for direct requests from this computer, never through a proxy. */
export function localRequest(req) {
  return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) &&
    /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? '') &&
    !req.headers.forwarded && !req.headers['x-forwarded-for'] && !req.headers['x-forwarded-host']
}
