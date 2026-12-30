import { homedir } from 'node:os'
import { join } from 'node:path'
import { openAccounts } from './accounts.mjs'
import { addDemoFiles } from './demo.mjs'
import { openFiles } from './files.mjs'
import { reject, respond } from './http.mjs'

/** The API behind /api/. Files go to <directory>/files, accounts to <directory>/users.sqlite. */
export function openApp({
  directory = process.env.UDUZGAK_DIR || join(homedir(), '.uduzgak'),
  signupKey = process.env.UDUZGAK_SIGNUP_KEY,
  demo = process.env.UDUZGAK_DEMO !== '0',
} = {}) {
  if (signupKey && signupKey.length < 20) {throw new Error('UDUZGAK_SIGNUP_KEY needs at least 20 characters')}
  const files = openFiles(join(directory, 'files'))
  const accounts = openAccounts(join(directory, 'users.sqlite'), { addHome: username => files.addHome(username), signupKey, demo })
  if (demo && accounts.addDemoUsers()) {addDemoFiles(files.disk)}

  return {
    close() {files.close(); accounts.close()},
    handle(req, res) {
      return respond(res, async () => {
        const { pathname, searchParams: query } = new URL(req.url, 'http://localhost')
        const [name, action, ...rest] = pathname.slice('/api/'.length).split('/')
        if (rest.length || (action && name !== 'account')) {reject(404, 'Unknown request.')}
        if (!['GET', 'POST'].includes(req.method)) {reject(405, 'Unknown request.')}
        if (name === 'account') {return accounts.handle(req, res, action)}
        return files.handle(req, res, { name, query, user: accounts.identify(req), findUser: name => accounts.findUser(name) })
      })
    },
  }
}
