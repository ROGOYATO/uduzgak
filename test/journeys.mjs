/**
 * Drives the built app in Chromium the way people use it, each journey on its own server and data.
 *
 *   npm run journeys                 every journey
 *   npm run journeys -- share chat   some of them
 *
 *   npm run journeys -- --dev       with the development build, where React mounts everything twice
 *
 * Needs Chrome. CHROME_PATH selects another browser.
 * Screenshots go to SCREENSHOTS, when that is set.
 */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { build } from 'vite'

const development = process.argv.includes('--dev')
const { CHROME_PATH, SCREENSHOTS } = process.env
const app = mkdtempSync(join(tmpdir(), 'uduzgak-app-'))
const project = '#/Robot%20project/'

function start(script, args, env) {
  const child = spawn(process.execPath, [script, ...args], { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'inherit'] })
  let output = ''
  child.stdout.on('data', data => {output += data})
  return {
    /** Waits for the program to print something. */
    async prints(pattern) {
      for (let tries = 0; tries < 200; tries++) {
        const match = pattern.exec(output)
        if (match) {return match[0]}
        await new Promise(resolve => {setTimeout(resolve, 50)})
      }
      throw new Error('Never printed ' + pattern + ', only: ' + output)
    },
    async stop() {
      if (child.exitCode !== null) {return}
      const stopped = new Promise(resolve => {child.once('exit', resolve)})
      child.kill()
      await stopped
    },
  }
}

async function startServer(port) {
  const directory = mkdtempSync(join(tmpdir(), 'uduzgak-journey-'))
  const service = start('accounts/run.mjs', [app], { UDUZGAK_DIR: directory, PORT: port })
  const url = 'http://localhost:' + port + '/'
  await service.prints(/runs on/)
  const servers = join(directory, 'servers')
  const settingsOf = id => JSON.parse(readFileSync(join(servers, id, 'settings', 'server.json'), 'utf8'))
  const id = username => readdirSync(servers).find(name => settingsOf(name).owner === username && existsSync(join(servers, name, 'files', 'My files.server')))
  const files = (username, ...path) => join(servers, id(username), 'files', ...path)
  const [{ id: robot }] = JSON.parse(readFileSync(files('demo-ada', 'My files.server'), 'utf8')).folders
  const extra = []
  return {
    url, directory, files, id, robot,
    /** Ada's folder, the way the others see it. */
    shared: '#/@' + id('demo-ada') + '/Robot%20project/',
    /** A server of its own, like the ones people run at home. */
    async add(name, address) {
      const host = start('server/run.mjs', [], {
        UDUZGAK_APP: url, PORT: address, UDUZGAK_FILES: join(directory, name, 'files'), UDUZGAK_SETTINGS: join(directory, name, 'settings'),
      })
      extra.push(host)
      await host.prints(/runs on/)
      return host
    },
    async stop() {
      await Promise.all([service, ...extra].map(program => program.stop()))
      rmSync(directory, { recursive: true, force: true })
    },
  }
}

function button(scope, name) {
  return scope.getByRole('button', { name, exact: true })
}

function row(page, name) {
  return page.getByRole('main').getByRole('row', { name })
}

async function choose(page, item, action) {
  await button(page.getByRole('main'), 'Actions for ' + item).last().click()
  await button(page, action).click()
}

async function create(page, type, name) {
  await button(page.getByRole('main'), 'New').click()
  await page.getByRole('main').getByRole('group', { name: 'New item' }).getByRole('button', { name: new RegExp('^' + type) }).click()
  if (!name) {return}
  await page.keyboard.type(name)
  await page.keyboard.press('Enter')
  await page.getByLabel(/^Name of the new/).waitFor({ state: 'detached' })
}

const journeys = {
  /** Folders and files: create, rename, move, delete, undo, find. */
  async files({ user, server }) {
    // Tall enough to drag across the whole sidebar without scrolling.
    const page = await user('demo-bob', undefined, { viewport: { width: 1200, height: 1500 } })
    const main = page.getByRole('main')
    await create(page, 'Folder', 'Trips')
    await main.getByText('This folder is empty').waitFor()
    await create(page, 'Note', 'Pack: list')
    await page.getByRole('textbox', { name: 'Pack- list.note' }).fill('Socks')
    await page.getByText('Saved', { exact: true }).waitFor()
    assert.equal(readFileSync(server.files('demo-bob', 'Trips', 'Pack- list.note'), 'utf8'), 'Socks')

    // Clicking the last part of the path renames it.
    await main.getByRole('heading', { level: 1 }).getByRole('button', { name: 'Pack- list.note' }).click()
    await page.keyboard.type('Packing')
    await page.keyboard.press('Enter')
    await page.getByRole('heading', { level: 1, name: /Packing/ }).waitFor()
    await choose(page, 'Packing.note', 'Move…')
    await page.getByLabel('/', { exact: true }).check()
    await button(page, 'Move').click()
    await page.waitForURL('**/#/Packing.note')
    assert.deepEqual(readdirSync(server.files('demo-bob')).sort(), ['Band', 'Ideas.note', 'My files.server', 'Packing.note', 'Reading.list', 'Trips'])

    await choose(page, 'Packing.note', 'Delete')
    await page.waitForURL('**/#/')
    await button(page, 'Undo').click()
    await main.getByRole('link', { name: 'Packing.note' }).waitFor()
    assert.ok(existsSync(server.files('demo-bob', 'Packing.note')))

    await main.getByRole('row', { name: /Packing/ }).dragTo(main.getByRole('row', { name: /Trips/ }))
    await page.getByText('Moved “Packing.note” to “Trips”.').waitFor()
    await page.keyboard.press('Control+K')
    await page.keyboard.type('pack')
    await page.getByRole('navigation', { name: 'Files' }).getByRole('link', { name: /Packing/ }).click()
    await page.waitForURL('**/#/Trips/Packing.note')

    await page.goto(server.url + '#/Trips')
    await page.locator('input[type=file]').setInputFiles({ name: 'data.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b') })
    await main.getByRole('link', { name: 'data.csv' }).click()
    await main.getByText('a,b').waitFor()

    // The gray name is kept when you click elsewhere, the next one gets a number, and Escape creates nothing.
    await page.goto(server.url + '#/Trips')
    const files = page.getByRole('navigation', { name: 'Files' })
    const add = async type => {
      await files.getByRole('link', { name: 'Trips' }).hover()
      await button(files, 'New item in Trips').click()
      await files.getByRole('button', { name: new RegExp('^' + type) }).locator('visible=true').click()
    }
    for (const name of ['New note', 'New note 2']) {
      await add('Note')
      const field = files.getByLabel('Name of the new note')
      assert.equal(await field.getAttribute('placeholder'), name)
      assert.ok(await field.evaluate(element => element === document.activeElement))
      await main.getByRole('columnheader', { name: 'Name' }).click()
      await main.getByRole('link', { name: name + '.note', exact: true }).waitFor()
    }
    await add('Chat')
    await page.keyboard.type('Never')
    await page.keyboard.press('Escape')
    await choose(page, 'New note 2.note', 'Rename')
    await page.keyboard.type('Second')
    await main.getByRole('columnheader', { name: 'Name' }).click()
    await main.getByRole('link', { name: 'Second.note' }).waitFor()
    assert.deepEqual(readdirSync(server.files('demo-bob', 'Trips')).sort(), ['New note.note', 'Packing.note', 'Second.note', 'data.csv'])
    // The same menu is in the sidebar, for any item without opening it.
    await files.getByRole('link', { name: 'Second.note' }).hover()
    await button(files, 'Actions for Second.note').click()
    await button(files, 'Rename').locator('visible=true').click()
    await page.keyboard.type('Third')
    await page.keyboard.press('Enter')

    // Dragged out to the root folder and back, all in the sidebar.
    await files.getByRole('link', { name: 'Third.note' }).dragTo(files.getByRole('link', { name: 'Root folder' }))
    await page.getByText('Moved “Third.note” to /.').waitFor()
    assert.ok(existsSync(server.files('demo-bob', 'Third.note')))
    await files.getByRole('link', { name: 'Third.note' }).dragTo(files.getByRole('link', { name: 'Trips' }))
    await page.getByText('Moved “Third.note” to “Trips”.').waitFor()
    assert.ok(existsSync(server.files('demo-bob', 'Trips', 'Third.note')))

    // A double click renames: in place in the sidebar, and at the top after opening it from a folder.
    await files.getByRole('link', { name: 'Third.note' }).dblclick()
    await files.getByLabel('New name for Third.note').waitFor()
    await page.keyboard.type('Fourth')
    await page.keyboard.press('Enter')
    await page.waitForURL('**/#/Trips/Fourth.note')
    await page.goto(server.url + '#/Trips')
    await main.getByRole('link', { name: 'Fourth.note' }).dblclick()
    await main.getByRole('heading', { level: 1 }).getByLabel('New name for Fourth.note').waitFor()
    await page.keyboard.type('Third')
    await page.keyboard.press('Enter')
    await page.waitForURL('**/#/Trips/Third.note')

    assert.ok(await files.evaluate(element => element.scrollWidth <= element.clientWidth), 'The sidebar scrolls sideways')

    // A right click opens the menu at the pointer, in a folder and in the sidebar.
    await page.goto(server.url + '#/Trips')
    await main.getByRole('link', { name: 'Third.note' }).click({ button: 'right' })
    await button(main, 'Rename').locator('visible=true').waitFor()
    await page.keyboard.press('Escape')
    await files.getByRole('link', { name: 'Third.note' }).click({ button: 'right' })
    await button(files, 'Delete').locator('visible=true').click()
    await files.getByRole('link', { name: 'Third.note' }).waitFor({ state: 'detached' })
    await page.goto(server.url + '#/Gone.md')
    await main.getByText('This was moved or deleted').waitFor()
  },

  /** The People file decides what others see, while they watch. */
  async share({ user, server }) {
    const ada = await user('demo-ada')
    const cem = await user('demo-cem', '#join=' + server.robot)
    const files = cem.getByRole('navigation', { name: 'Files' })
    await files.getByRole('link', { name: 'Tasks.list' }).waitFor()
    assert.equal(await files.getByRole('link', { name: 'Budget.note' }).count(), 0)
    assert.equal(await files.getByRole('link', { name: 'Groceries.list' }).count(), 0)

    await files.getByRole('img', { name: 'Shared by demo-ada, view only' }).waitFor()
    const own = ada.getByRole('navigation', { name: 'Files' })
    await own.getByRole('img', { name: 'Shared with 2 people' }).waitFor()
    await own.getByRole('link', { name: 'Budget.note' }).getByRole('img', { name: 'Private' }).waitFor()
    await ada.goto(server.url + project + 'People.people')
    await ada.getByLabel('Budget.note', { exact: true }).selectOption('Can view')
    await ada.getByLabel('Tasks.list', { exact: true }).selectOption('Private')
    await files.getByRole('link', { name: 'Budget.note' }).click()
    await cem.getByText('Only Ada sees this file').waitFor()
    assert.equal(await cem.getByRole('textbox', { name: 'Budget.note' }).count(), 0)
    await files.getByRole('link', { name: 'Tasks.list' }).waitFor({ state: 'detached' })

    await ada.getByLabel('Access for demo-cem').selectOption('Can edit')
    await cem.goto(server.url + server.shared.slice(0, -1))
    await button(cem.getByRole('main'), 'New').waitFor()
    assert.deepEqual(JSON.parse(readFileSync(server.files('demo-ada', 'Robot project', 'People.people'), 'utf8')), {
      people: { 'demo-bob': 'edit', 'demo-cem': 'edit' }, shares: { 'Budget.note': 'view', 'Plan.md': 'view', 'Tasks.list': 'none' },
    })

    await ada.getByLabel('Username to add').fill('nobody-here')
    await button(ada, 'Add').click()
    await ada.getByRole('alert').getByText('No account is called').waitFor()
    await button(ada, 'Remove demo-cem').click()
    await cem.getByText('You are not on the list').waitFor()

    await ada.goto(server.url + '#/')
    await create(ada, 'Folder', 'Party')
    await button(ada.getByRole('main'), 'Share').click()
    await ada.getByLabel('Username to add').fill('demo-cem')
    await ada.getByLabel('Access for the new person').selectOption('Can view')
    await button(ada, 'Add').click()
    const party = await ada.getByLabel('Folder ID', { exact: true }).textContent()
    await cem.goto(server.url + '#join=' + party.toLowerCase())
    await cem.getByRole('heading', { level: 1, name: /Party/ }).waitFor()
    await cem.getByRole('main').getByRole('link', { name: 'People', exact: true }).click()
    await button(cem, 'Leave this folder').click()
    await cem.getByText('You left the folder.').waitFor()
    await choose(ada, 'People.people', 'Stop sharing')
    await ada.waitForURL('**/#/Party')
    await button(ada.getByRole('main'), 'Share').waitFor()
  },

  /** Tasks as a list and as a board, stored as Markdown. */
  async tasks({ user, server }) {
    const ada = await user('demo-ada', project + 'Tasks.list')
    const bob = await user('demo-bob', '#join=' + server.robot)
    await bob.getByRole('main').getByRole('link', { name: 'Tasks.list' }).click()
    await button(ada, 'Add a task').click()
    await ada.getByRole('textbox', { name: 'Add a task' }).fill('Paint the frame !high @demo-bob due:2030-02-01')
    await ada.keyboard.press('Enter')
    const row = bob.getByRole('listitem').filter({ hasText: 'Paint the frame' })
    await row.getByText('@demo-bob').waitFor()
    await row.getByRole('checkbox').click()
    await ada.getByRole('checkbox', { name: 'Paint the frame', checked: true }).waitFor()

    await ada.getByText('Board', { exact: true }).click()
    await ada.getByRole('region', { name: 'To do' }).getByRole('button', { name: /Print/ }).dragTo(ada.getByRole('region', { name: 'Doing' }))
    await ada.getByRole('region', { name: 'Doing' }).getByRole('button', { name: /Print/ }).click()
    await ada.getByLabel('Note', { exact: true }).fill('Black\n- [ ] not a task')
    await ada.getByLabel('Priority').selectOption('Normal')
    await button(ada, 'Save').click()
    await ada.getByRole('dialog').waitFor({ state: 'detached' })
    await ada.getByRole('button', { name: 'Add to Doing' }).click()
    await ada.keyboard.type('Sand the edges')
    await ada.keyboard.press('Enter')
    await ada.getByRole('region', { name: 'Doing' }).getByRole('button', { name: 'Sand the edges' }).waitFor()

    await ada.getByText('Calendar', { exact: true }).click()
    const day = ada.locator('.days > li[data-outside=false]').nth(9)
    await day.getByRole('button', { name: /Add a task on/ }).click()
    await ada.keyboard.type('Demo day')
    await ada.keyboard.press('Enter')
    await day.getByRole('button', { name: 'Demo day' }).waitFor()
    await ada.getByRole('button', { name: 'Demo day' }).dragTo(ada.locator('.days > li[data-outside=false]').nth(11))
    await ada.locator('.days > li[data-outside=false]').nth(11).getByRole('button', { name: 'Demo day' }).waitFor()
    await ada.getByText('List', { exact: true }).click()
    await ada.getByLabel('Filter tasks').fill('@demo-bob paint')
    assert.equal(await ada.getByRole('checkbox').count(), 1)
    await ada.getByLabel('Filter tasks').fill('')
    await choose(ada, 'Demo day', 'Delete')
    await choose(ada, 'Sand the edges', 'Delete')
    await choose(ada, 'Print the wheels', 'Move up')
    await choose(ada, 'Test the battery', 'Delete')
    await button(ada, 'Undo').click()
    await ada.getByRole('checkbox', { name: 'Test the battery' }).waitFor()
    const text = readFileSync(server.files('demo-ada', 'Robot project', 'Tasks.list'), 'utf8')
    assert.match(text, /- \[\/\] Print the wheels\n {4}Black\n {4}- \\\[ \] not a task\n- \[ \] Test the battery @demo-ada due:/)
    assert.match(text, /- \[x\] Paint the frame !high @demo-bob due:2030-02-01\n$/)
  },

  /** Two people type in one document. Nobody's text disappears. */
  async text({ user, server }) {
    const ada = await user('demo-ada')
    await create(ada, 'Document', 'Draft')
    await ada.getByRole('textbox', { name: 'Draft.md' }).fill('# Hello\n\n**Bold** <img src=x onerror=alert(1)> [no](javascript:alert(1))')
    await ada.getByText('Saved', { exact: true }).waitFor()
    await ada.getByText('Read', { exact: true }).click()
    await ada.getByRole('heading', { level: 2, name: 'Hello' }).waitFor()
    assert.equal(await ada.locator('article img, article a').count(), 0)

    await ada.getByText('Edit', { exact: true }).click()
    const path = server.files('demo-ada', 'Draft.md')
    writeFileSync(path, 'From another editor')
    await ada.getByRole('textbox', { name: 'Draft.md' }).fill('Mine')
    await ada.getByText('Someone else changed this file').waitFor()
    assert.equal(readFileSync(path, 'utf8'), 'From another editor')
    await button(ada, 'Keep my text').click()
    await ada.getByText('Saved', { exact: true }).waitFor()
    assert.equal(readFileSync(path, 'utf8'), 'Mine')
    writeFileSync(path, 'Changed on disk')
    await ada.waitForFunction(() => document.querySelector('textarea').value === 'Changed on disk')
    // Leaving right after typing still saves.
    await ada.getByRole('textbox', { name: 'Draft.md' }).fill('Last words')
    await ada.getByRole('link', { name: 'Root folder' }).first().click()
    await ada.waitForTimeout(500)
    assert.equal(readFileSync(path, 'utf8'), 'Last words')
  },

  /** Messages, attachments and a call between two people. */
  async chat({ user, server }) {
    const ada = await user('demo-ada', project + 'General.chat')
    const bob = await user('demo-bob', '#join=' + server.robot)
    await bob.getByRole('main').getByRole('link', { name: 'General.chat' }).click()
    const cem = await user('demo-cem', '#join=' + server.robot)
    await cem.getByRole('main').getByRole('link', { name: 'General.chat' }).click()
    await ada.getByLabel('Message', { exact: true }).fill('Lunch?')
    await ada.keyboard.press('Enter')
    await bob.getByText('Lunch?').waitFor()
    await cem.getByText('Lunch?').waitFor()
    await cem.getByText('You can read this chat').waitFor()
    await bob.locator('input[type=file]').setInputFiles('public/icon.svg')
    await ada.getByRole('button', { name: /icon\.svg/ }).waitFor()
    assert.ok(existsSync(server.files('demo-ada', 'Robot project', 'General.chat', 'icon.svg')))
    await ada.locator('input[type=file]').setInputFiles({ name: 'dot.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') })
    await bob.getByRole('img', { name: 'dot.png' }).waitFor()

    await button(ada, 'Start call').click()
    await button(bob, 'Join call').click()
    await button(bob, 'Camera off').click()
    await ada.waitForFunction(() => document.querySelector('video[aria-label="demo-bob"]')?.videoWidth > 0)
    await button(ada, 'Leave').click()
    await bob.getByText('Nobody else is here yet.').waitFor()
  },

  /** A folder ID or link, with and without a password, and the list of folders on a second device. */
  async connect({ user, server, visit }) {
    const ada = await user('demo-ada', project + 'People.people')
    const id = await ada.getByLabel('Folder ID', { exact: true }).textContent()
    assert.equal(id, server.robot)
    const eve = await visit()
    await button(eve, 'Create an account').click()
    await eve.getByLabel('Username').fill('eve-new')
    await eve.getByLabel('Password').fill('a long enough password')
    await button(eve, 'Create account').click()
    const main = eve.getByRole('main')
    await main.getByRole('button', { name: /^Connect to a folder/ }).last().click()
    await eve.keyboard.type('1234')
    await eve.keyboard.press('Enter')
    await eve.getByRole('alert').getByText('looks like').waitFor()
    await main.getByLabel('Folder ID or link').fill(id.replace('-', ' ').toLowerCase())
    await eve.keyboard.press('Enter')
    await main.getByText('You are not on the list').waitFor()

    await ada.getByLabel('Folder password').fill('open sesame')
    await button(ada, 'Set').click()
    await main.getByText('This folder has a password').waitFor()
    await main.getByLabel('Folder password').fill('wrong one')
    await button(main, 'Open').click()
    await eve.getByRole('alert').getByText('not the password').waitFor()
    await main.getByLabel('Folder password').fill('open sesame')
    await button(main, 'Open').click()
    await main.getByRole('heading', { level: 1, name: /Robot project/ }).waitFor()
    await main.getByText('view only').waitFor()
    await ada.getByLabel('Access for eve-new').waitFor()
    assert.ok(!readFileSync(server.files('demo-ada', 'My files.server'), 'utf8').includes('sesame'))

    // The list of folders goes to another device as a file.
    await eve.goto(server.url + '#/Connected.folders')
    await main.getByText(id).waitFor()
    const [file] = await Promise.all([eve.waitForEvent('download'), button(main, 'Download').click()])
    assert.equal(file.suggestedFilename(), 'Connected.folders')
    const second = await visit()
    await second.getByLabel('Username').fill('eve-new')
    await second.getByLabel('Password').fill('a long enough password')
    await button(second, 'Sign in').click()
    await second.getByText('Files of your own need a server').waitFor()
    await second.evaluate(text => {
      const data = new DataTransfer()
      data.items.add(new File([text], 'Connected.folders'))
      document.querySelector('.folder').dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }))
    }, readFileSync(await file.path(), 'utf8'))
    await second.getByRole('main').getByRole('link', { name: 'Robot project' }).waitFor()

    // Someone who is removed stays out, although they know the password.
    await button(ada, 'Remove eve-new').click()
    await second.getByRole('main').getByText('No access').waitFor()
    await choose(second, 'Robot project', 'Remove from my root folder')
    await second.getByRole('main').getByRole('link', { name: 'Robot project' }).waitFor({ state: 'detached' })
    await second.goto(server.url + '#join=1111-1111')
    await second.getByRole('alert').getByText('No folder has the ID').waitFor()
  },

  /** A server of its own: set up by its link, chosen for a folder, turned off and on again. */
  async servers({ user, server, port }) {
    const ada = await user('demo-ada')
    const main = ada.getByRole('main')
    const bob = await user('demo-bob', '#join=' + server.robot)
    await bob.getByRole('heading', { level: 1, name: /Robot project/ }).waitFor()
    const lab = await server.add('lab', port + 50)
    await ada.goto(await lab.prints(/http\S+#setup=\S+/))
    await main.getByText('Only continue if you started it yourself').waitFor()
    await main.getByLabel('Name of the server').fill('Attic')
    await button(main, 'Connect').click()
    await main.getByRole('link', { name: 'Attic.server' }).waitFor()

    await ada.goto(server.url + project + 'People.people')
    await ada.getByLabel('Shared through').selectOption('Attic')
    await ada.getByText('The old server keeps a copy in its trash.').waitFor()
    assert.equal(await ada.getByLabel('Folder ID', { exact: true }).textContent(), server.robot)
    const files = (...path) => join(server.directory, 'lab', 'files', ...path)
    assert.deepEqual(readdirSync(files('Robot project')).sort(), ['Budget.note', 'General.chat', 'Hardware', 'Meetings', 'People.people', 'Plan.md', 'Software', 'Tasks.list'])
    assert.ok(!existsSync(server.files('demo-ada', 'Robot project')))
    // Bob does nothing. The folder comes back from its new server.
    await bob.waitForURL(url => /@.*Robot%20project/.test(url.hash) && !url.hash.startsWith(server.shared.slice(0, -1)))
    await bob.getByRole('main').getByRole('link', { name: 'Tasks.list' }).click()
    await button(bob, 'Add a task').click()
    await bob.keyboard.type('Written by Bob')
    await bob.keyboard.press('Enter')
    await bob.getByRole('checkbox', { name: 'Written by Bob' }).waitFor()
    assert.match(readFileSync(files('Robot project', 'Tasks.list'), 'utf8'), /Written by Bob/)

    await ada.goto(server.url + '#/')
    await main.getByRole('link', { name: 'Attic.server' }).click()
    await main.getByRole('checkbox', { name: 'Robot project' }).click()
    await bob.getByText('not shared right now').waitFor()
    await main.getByRole('checkbox', { name: 'Robot project' }).click()
    await bob.getByRole('checkbox', { name: 'Written by Bob' }).waitFor()
    await main.getByLabel(/Keep what I create/).click()
    await ada.goto(server.url + '#/')
    await create(ada, 'Note', 'On the lab server')
    assert.ok(existsSync(files('On the lab server.note')))

    // One server that is off leaves the rest of the root folder alone.
    await ada.getByRole('textbox', { name: 'On the lab server.note' }).fill('Before')
    await ada.getByText('Saved', { exact: true }).waitFor()
    await lab.stop()
    // What someone types meanwhile is kept, and saved when the server is back.
    await ada.getByRole('textbox', { name: 'On the lab server.note' }).fill('Typed while it was off')
    await ada.getByText('Not saved').waitFor()
    await ada.getByRole('navigation').getByText('Offline').waitFor()
    assert.equal(await ada.getByRole('textbox', { name: 'On the lab server.note' }).inputValue(), 'Typed while it was off')
    await bob.getByRole('alert').getByText('Cannot reach the server').first().waitFor()
    await bob.getByRole('checkbox', { name: 'Written by Bob' }).waitFor()
    await bob.getByRole('main').getByRole('link', { name: 'Robot project' }).click()
    await bob.getByText('does not answer').waitFor()
    await server.add('lab', port + 50)
    await button(bob, 'Try again').click()
    await bob.getByRole('main').getByRole('link', { name: 'Tasks.list' }).waitFor()

    await ada.getByText('Saved', { exact: true }).waitFor()
    assert.equal(readFileSync(files('On the lab server.note'), 'utf8'), 'Typed while it was off')

    // Sharing a new folder on the lab server through the server file.
    await ada.goto(server.url + '#/')
    await create(ada, 'Folder', 'Second')
    await ada.goto(server.url + '#/')
    await main.getByRole('link', { name: 'Attic.server' }).click()
    await main.getByRole('checkbox', { name: 'Second' }).click()
    await main.getByRole('listitem').filter({ hasText: 'Second' }).getByRole('link', { name: 'People' }).click()
    await ada.getByLabel('Folder ID', { exact: true }).waitFor()
  },

  /** What the demo shows each person right after signing in. */
  async demo({ user }) {
    const [ada, bob, cem, dia] = await Promise.all(['demo-ada', 'demo-bob', 'demo-cem', 'demo-dia'].map(name => user(name)))
    await Promise.all([
      row(ada, /Competition.*1 person/).waitFor(), row(ada, /Band.*From demo-bob/).waitFor(),
      row(bob, /Competition.*From demo-ada/).waitFor(), row(bob, /Robot project.*From demo-ada/).waitFor(),
      row(cem, /Band.*From demo-bob/).waitFor(), row(dia, /Password/).waitFor(), row(dia, /No access/).waitFor(),
    ])
    await row(dia, /Password/).getByRole('link').click()
    await dia.getByLabel('Folder password').fill('robots-2027')
    await button(dia, 'Open').click()
    await dia.getByRole('main').getByRole('link', { name: 'Arena.png' }).click()
    await dia.getByRole('img', { name: 'Arena.png' }).waitFor()
    // Cem views the project, but edits one folder in it.
    const tree = cem.getByRole('navigation', { name: 'Files' })
    await tree.getByRole('link', { name: 'Hardware' }).click()
    await button(cem.getByRole('main'), 'New').waitFor()
    await tree.getByRole('link', { name: 'Software' }).click()
    await cem.getByRole('heading', { level: 1, name: /Software/ }).waitFor()
    assert.equal(await button(cem.getByRole('main'), 'New').count(), 0)
    await tree.getByRole('link', { name: 'Rehearsals.chat' }).click()
    await cem.getByText('A bit slower maybe').waitFor()
    await ada.getByRole('navigation', { name: 'Files' }).getByRole('link', { name: 'General.chat' }).click()
    await ada.getByRole('img', { name: 'Frame sketch.png' }).waitFor()
  },

  /** Signing up and out, and a page that works at 320 pixels with the keyboard. */
  async account({ user, server, visit }) {
    const page = await visit({ viewport: { width: 320, height: 640 } })
    await button(page, 'Create an account').click()
    await page.getByLabel('Username').fill('new-person')
    await page.getByLabel('Password').fill('a long enough password')
    await button(page, 'Create account').click()
    await page.getByText('Files of your own need a server').waitFor()
    await page.getByRole('main').getByRole('button', { name: /^Keep files here/ }).last().click()
    await page.getByRole('main').getByRole('button', { name: /^Task list/ }).last().waitFor()
    await button(page, 'Files').click()
    await page.keyboard.press('Escape')
    await page.getByRole('main').getByRole('button', { name: /^Task list/ }).last().click()
    await page.keyboard.type('Home')
    await page.keyboard.press('Enter')
    await button(page, 'Add a task').waitFor()
    for (const hash of ['#/', '#/Home.list', '#/My%20files.server', '#setup', '#setup=1&address=https://a-rather-long-name.files.example.com']) {
      await page.goto(server.url + hash)
      await page.waitForTimeout(200)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), hash + ' is wider than the screen')
    }
    await button(page, 'Files').click()
    await button(page, 'Sign out').click()
    await page.getByLabel('Username').fill('new-person')
    await page.getByLabel('Password').fill('wrong password here')
    await button(page, 'Sign in').click()
    await page.getByRole('alert').getByText('Wrong username or password.').waitFor()

    const ada = await user('demo-ada', project, { viewport: { width: 320, height: 640 } })
    for (const name of ['', 'People.people', 'Tasks.list', 'Plan.md', 'General.chat']) {
      await ada.goto(server.url + project + name)
      await ada.waitForTimeout(300)
      assert.ok(await ada.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('main').scrollWidth <= innerWidth), name + ' is wider than the screen')
    }
  },
}

async function run(name, browser, port) {
  const server = await startServer(port)
  const contexts = []
  const problems = []
  async function visit(options) {
    const context = await browser.newContext({ viewport: { width: 1200, height: 760 }, permissions: ['camera', 'microphone'], ...options })
    context.setDefaultTimeout(12_000)
    contexts.push(context)
    const page = await context.newPage()
    page.on('pageerror', error => problems.push(error.message))
    await page.goto(server.url)
    return page
  }
  async function user(username, hash, options) {
    const page = await visit(options)
    await page.getByRole('button', { name: new RegExp('^' + username) }).click()
    await page.locator('#content').waitFor()
    if (hash) {await page.goto(server.url + hash)}
    return page
  }
  try {
    await journeys[name]({ user, visit, server, port })
    assert.deepEqual(problems, [])
    process.stdout.write('passed  ' + name + '\n')
    return true
  } catch (error) {
    process.stdout.write('FAILED  ' + name + '\n' + error.stack + '\n' + problems.join('\n') + '\n')
    return false
  } finally {
    if (SCREENSHOTS) {
      mkdirSync(SCREENSHOTS, { recursive: true })
      const pages = contexts.flatMap(context => context.pages())
      await Promise.all(pages.map((page, index) => page.screenshot({ path: join(SCREENSHOTS, name + '-' + (index + 1) + '.png') })))
    }
    await Promise.all(contexts.map(context => context.close()))
    await server.stop()
  }
}

const chosen = process.argv.slice(2).filter(name => name !== '--dev')
const names = chosen.length ? chosen : Object.keys(journeys)
const unknown = names.find(name => !Object.hasOwn(journeys, name))
if (unknown) {throw new Error('Unknown journey "' + unknown + '". Choose from: ' + Object.keys(journeys).join(', '))}
process.env.NODE_ENV = development ? 'development' : 'production'
await build({ mode: process.env.NODE_ENV, logLevel: 'warn', build: { outDir: app, emptyOutDir: true, minify: !development } })
const browser = await chromium.launch({
  executablePath: CHROME_PATH, channel: CHROME_PATH ? undefined : 'chrome',
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
})
const results = await Promise.all(names.map((name, index) => run(name, browser, (development ? 4320 : 4300) + index)))
await browser.close()
rmSync(app, { recursive: true })
process.exitCode = results.every(Boolean) ? 0 : 1
