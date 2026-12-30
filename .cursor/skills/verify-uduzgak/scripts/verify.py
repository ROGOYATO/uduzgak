#!/usr/bin/env python3
"""Run isolated real-browser journeys against uduzgak, retaining evidence."""
import argparse
import base64
from contextlib import contextmanager
import json
import os
from pathlib import Path
import socket
import subprocess
import tempfile
import time
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[4]
PROJECT = 'Verification project'
TASK = 'Verification task'
FEATURES = ('workspace', 'board', 'gantt', 'search', 'backup', 'staging', 'remote-preview', 'accounts')
TEAM_KEYS = {'Design': 'design-test-key-local-only', 'Research': 'research-test-key-local-only'}


def free_port():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        return sock.getsockname()[1]


def doctor(process, url):
    deadline = time.monotonic() + 20
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError('Vite terminated; inspect vite.log')
        try:
            with urlopen(url, timeout=1) as response:
                if '<title>uduzgak</title>' in response.read().decode():
                    return
        except OSError:
            pass
        time.sleep(0.2)
    raise RuntimeError('Expected uduzgak HTML not served by the launched process')


def create_task(page, title, target=PROJECT):
    page.get_by_label(f'Task title for {target}', exact=True).fill(title)
    page.get_by_role('button', name='Add task', exact=True).click()
    expect(page.get_by_label(f'Status for {title}', exact=True)).to_be_visible()


def create_workspace(page):
    expect(page.get_by_role('heading', name='Create your first list', exact=True)).to_be_visible()
    page.get_by_label('List name', exact=True).fill(PROJECT)
    page.get_by_role('button', name='Create list', exact=True).click()
    expect(page.get_by_role('heading', name=PROJECT, exact=True)).to_be_visible()
    expect(page.get_by_label(f'Task title for {PROJECT}', exact=True)).to_be_focused()
    expect(page.get_by_label('Select all visible tasks', exact=True)).to_be_hidden()
    create_task(page, TASK)


def snapshot(page, evidence, label):
    page.screenshot(path=evidence / f'{label}.png', full_page=True)
    (evidence / f'{label}.aria.txt').write_text(page.locator('body').aria_snapshot(), encoding='utf-8')


@contextmanager
def reject_workspace_writes(page):
    page.evaluate("""() => {
        const original = IDBObjectStore.prototype.put;
        window.verifyRestoreStorage = () => {IDBObjectStore.prototype.put = original};
        IDBObjectStore.prototype.put = function(value, key) {
            if (this.name === 'documents' && key === 'workspace-app.workspace') throw new Error('Synthetic storage unavailable');
            return original.apply(this, arguments);
        };
    }""")
    try:
        yield
    finally:
        page.evaluate("() => {window.verifyRestoreStorage(); delete window.verifyRestoreStorage}")


def stored_workspace(page):
    # Read-only side-effect observation; never use storage to drive the app.
    return page.evaluate("""() => new Promise((resolve, reject) => {
        const open = indexedDB.open('uduzgak-records')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
            const db = open.result
            const tx = db.transaction(['documents', 'tasks', 'activity'])
            const header = tx.objectStore('documents').get('workspace-app.workspace')
            const tasks = tx.objectStore('tasks').getAll()
            const activity = tx.objectStore('activity').getAll()
            tx.oncomplete = () => {
                const {document} = JSON.parse(header.result)
                function unpack(records) {
                    const rows = []
                    for (const record of records) {
                        if (Array.isArray(record)) rows[record[0]] = JSON.parse(record[1])
                        else rows.push(...[JSON.parse(record)].flat())
                    }
                    return rows
                }
                document.workspace.tasks = unpack(tasks.result)
                if (document.workspace.activity) document.workspace.activity = unpack(activity.result)
                resolve(JSON.stringify(document))
            }
            tx.onabort = () => reject(tx.error)
            db.close()
        }
    })""")


def verify_large_import(page, target, evidence):
    backup = json.loads(target.read_text(encoding='utf-8'))
    task = backup['workspace']['tasks'][0]
    backup['workspace']['tasks'] = [dict(task, id=f'row-{i}', title=f'Row {i}') for i in range(257)]
    large = evidence / 'large.json'
    large.write_text(json.dumps(backup), encoding='utf-8')

    def restore(path, count):
        page.get_by_role('link', name='Data & sync', exact=True).click()
        page.get_by_label('Import backup', exact=True).set_input_files(path)
        page.get_by_role('button', name='Replace local data', exact=True).click()
        page.get_by_role('link', name='Back to tasks', exact=True).click()
        expect(page.locator('.project-visible-count')).to_contain_text(f'of {count} tasks')
        assert len(json.loads(stored_workspace(page))['workspace']['tasks']) == count

    restore(large, 257)
    for mode in ('Board', 'Timeline', 'List'):
        page.get_by_role('button', name=mode, exact=True).click()
        expect(page.locator('[id^="task-open-"]')).to_have_count(100)
        if mode in ('Board', 'List'):
            last = page.locator('.task-work-item').last
            title = last.locator('.task-detail-trigger')
            title.focus()
            expect(title).to_be_in_viewport()
            trigger = last.locator('.task-action-trigger')
            trigger.press('Enter')
            menu = last.get_by_role('group', name='Actions for Row 99', exact=True)
            expect(menu).to_be_in_viewport(ratio=1)
            page.keyboard.press('Escape')
            expect(trigger).to_be_focused()
            expect(menu).to_have_count(0)
    page.get_by_role('button', name='Next page', exact=True).click()
    expect(page.get_by_label('Status for Row 100', exact=True)).to_have_count(1)
    expect(page.get_by_label('Status for Row 0', exact=True)).to_have_count(0)
    page.get_by_role('button', name='Previous page', exact=True).click()
    status = page.get_by_label('Status for Row 0', exact=True)
    status.select_option('doing')
    assert json.loads(stored_workspace(page))['workspace']['tasks'][0]['status'] == 'doing'
    page.reload()
    expect(status).to_have_value('doing')
    restore(target, 1)
    page.reload()
    expect(page.get_by_label(f'Status for {TASK}', exact=True)).to_be_visible()
    expect(status).to_have_count(0)


def verify_recovery(page, evidence):
    toggle = page.get_by_label('Automatic backups', exact=True)
    expect(toggle).to_be_enabled()
    expect(toggle).not_to_be_checked()
    toggle.click()
    copies = page.locator('.local-recovery li')
    expect(copies).to_have_count(1)
    page.get_by_role('link', name='Back to tasks', exact=True).click()
    before = stored_workspace(page)
    other = page.context.new_page()
    other.goto(page.url)
    expect(other.get_by_label(f'Status for {TASK}', exact=True)).to_be_visible()
    page.evaluate('''() => {
        const original = IDBObjectStore.prototype.put
        IDBObjectStore.prototype.put = function(value, key) {
            const request = original.apply(this, arguments)
            if (key === 'workspace-app.workspace') {
                IDBObjectStore.prototype.put = original
                request.onsuccess = () => request.transaction.abort()
            }
            return request
        }
    }''')
    create_task(page, 'Retry task')
    retry = page.get_by_role('button', name='Retry saving', exact=True)
    expect(retry).to_be_visible()
    assert stored_workspace(page) == before
    expect(copies).to_have_count(1)
    retry.click()
    expect(retry).to_be_hidden()
    assert 'Retry task' in stored_workspace(page)
    page.get_by_role('link', name='Data & sync', exact=True).click()
    expect(copies).to_have_count(2)
    with page.expect_download() as download:
        copies.first.get_by_role('button').click()
    target = evidence / 'recovery.json'
    download.value.save_as(target)
    backup = json.loads(target.read_text(encoding='utf-8'))
    assert any(task['title'] == 'Retry task' for task in backup['workspace']['tasks'])
    snapshot(page, evidence, 'local-recovery')
    toggle.click()
    expect(toggle).not_to_be_checked()
    expect(copies).to_have_count(2)
    page.get_by_role('button', name='Clear copies', exact=True).click()
    page.get_by_role('button', name='Delete copies', exact=True).click()
    expect(copies).to_have_count(0)
    create_task(other, 'Stale edit')
    expect(other.get_by_role('alert')).to_contain_text('Another tab')
    other.close()
    saved = stored_workspace(page)
    assert 'Retry task' in saved and 'Stale edit' not in saved


def verify_remote_preview(page, url, evidence):
    prior = stored_workspace(page)
    task_id = next(task['id'] for task in json.loads(prior)['workspace']['tasks'] if task['title'] == TASK)
    room, secret = 'a' * 64, 'b' * 64
    packet = page.evaluate("""async ({room, secret, taskId}) => {
        const {prepareRoomChange} = await import('/src/persistence/room-change-envelope.ts')
        const payload = {id:'verification:1', actor:'verification', clock:1,
            entity:taskId, field:'title', value:'Remote verification title'}
        const result = await prepareRoomChange(room, secret, new TextEncoder().encode(JSON.stringify(payload)))
        return {id:result.id, ciphertext:[...result.ciphertext]}
    }""", {'room': room, 'secret': secret, 'taskId': task_id})
    response = {'changes': [{'id': packet['id'],
        'ciphertext': base64.urlsafe_b64encode(bytes(packet['ciphertext'])).decode().rstrip('=')}]}
    offline = False
    downloads = []

    def respond(route):
        assert route.request.method == 'GET'
        downloads.append(route.request.url)
        if offline:
            route.abort()
        else:
            route.fulfill(json=response)

    page.route(f'{url}v1/rooms/{room}/changes', respond)
    panel = page.get_by_role('region', name='Encrypted room preview', exact=True)
    proposed = panel.get_by_role('region', name='Proposed remote Task changes')
    error = panel.get_by_role('alert')

    def fill(key):
        panel.get_by_label('Server URL', exact=True).fill(url)
        panel.get_by_label('Room ID', exact=True).fill(room)
        panel.get_by_label('Room encryption key', exact=True).fill(key)
        panel.get_by_label('Room access token', exact=True).fill('synthetic-token')

    def preview():
        panel.get_by_role('button', name='Preview encrypted changes', exact=True).click()

    fill(secret)
    preview()
    expect(proposed).to_contain_text('Remote verification title')
    snapshot(page, evidence, 'remote-preview-authenticated')
    observed = page.evaluate("""async room => {
        const {createIndexedDbOutboxBackend} = await import('/src/persistence/indexeddb-outbox.ts')
        const backend = createIndexedDbOutboxBackend()
        const keys = await backend.keys()
        const cache = keys.filter(key => key.startsWith('register-packet:' + room + ':'))
        return {keys, values: await Promise.all(cache.map(key => backend.get(key)))}
    }""", room)
    assert observed == {'keys': [f'register-packet:{room}:{packet["id"]}'],
        'values': [packet['ciphertext']]}, observed

    # No replay packet is supplied after reload; the cached ciphertext still needs the key.
    response['changes'] = []
    page.reload(wait_until='domcontentloaded')
    page.get_by_text('Encrypted sharing', exact=True).click()
    page.locator('summary').filter(has_text='Preview changes').click()
    fill(secret)
    preview()
    expect(proposed).to_contain_text('Remote verification title')
    fill('c' * 64)
    preview()
    expect(error).to_be_visible()
    expect(proposed).to_have_count(0)
    snapshot(page, evidence, 'remote-preview-wrong-key')

    fill(secret)
    preview()
    expect(proposed).to_contain_text('Remote verification title')
    offline = True
    preview()
    expect(error).to_be_visible()
    expect(proposed).to_have_count(0)
    assert len(downloads) == 4, downloads
    assert stored_workspace(page) == prior
    (evidence / 'remote-preview-storage.json').write_text(json.dumps(observed, indent=2), encoding='utf-8')


def verify_task_menu_scroll(page):
    page.set_viewport_size({'width': 320, 'height': 480})
    trigger = page.get_by_role('button', name=f'Task actions for {TASK}', exact=True)
    menu = page.get_by_role('group', name=f'Actions for {TASK}', exact=True)
    switch = page.get_by_role('button', name='Dark mode', exact=True)
    for theme in ('light', 'dark'):
        expect(page.locator('html')).to_have_attribute('data-theme', theme)
        trigger.click()
        expect(menu).to_be_visible()
        # Simulate a delayed notification after scrolling the trigger into view.
        page.evaluate("document.dispatchEvent(new Event('scroll'))")
        expect(menu).to_be_in_viewport(ratio=1)
        page.keyboard.press('Escape')
        expect(trigger).to_be_focused()
        expect(menu).to_be_hidden()
        trigger.click()
        expect(menu).to_be_visible()
        page.evaluate('window.scrollBy(0, window.scrollY > 0 ? -50 : 50)')
        expect(menu).to_be_hidden()
        switch.click()


def verify_root_tree(page, nav, evidence):
    directory = page.get_by_role('navigation', name='Browse folders')
    dialog = page.get_by_role('dialog')

    def click(container, name):
        container.get_by_role('button', name=name, exact=True).click()

    def open_at(button):
        button.click()
        expect(dialog).to_be_visible()
        rect = button.bounding_box()
        menu = dialog.bounding_box()
        assert menu['x'] <= rect['x'] + rect['width'] and rect['x'] <= menu['x'] + menu['width']
        assert min(abs(menu['y'] - rect['y'] - rect['height']),
                   abs(rect['y'] - menu['y'] - menu['height'])) <= 5, (rect, menu)
        assert menu['x'] >= 0 and menu['x'] + menu['width'] <= page.viewport_size['width']

    nav.get_by_role('link', name='Root folder', exact=True).click()
    add = page.get_by_role('main', name='Root folder').get_by_role('button', name='New item', exact=True)
    open_at(add)
    page.keyboard.press('ArrowDown')
    expect(dialog.get_by_role('button', name='Folder', exact=True)).to_be_focused()
    click(dialog, 'Note')
    expect(dialog.get_by_label('Page title')).to_be_focused()
    click(dialog, 'Back')
    page.keyboard.press('Escape')
    expect(add).to_be_focused()
    project = directory.get_by_role('button', name=f'List menu for {PROJECT}')
    open_at(project)
    expect(dialog.get_by_role('button', name='Manage list')).to_be_visible()
    click(dialog, 'Rename')
    expect(dialog.get_by_label('New name')).to_have_value(PROJECT)
    page.get_by_role('searchbox').click()
    expect(dialog).to_have_count(0)
    open_at(add)
    click(dialog, 'Folder')
    dialog.get_by_label('Folder name', exact=True).fill('Design')
    click(dialog, 'Create folder')
    page.reload(wait_until='domcontentloaded')
    click(directory, 'Actions for Design')
    click(dialog, 'New item here')
    click(dialog, 'List')
    expect(dialog.get_by_role('combobox', name='Folder', exact=True)).to_have_value('Design')
    dialog.get_by_label('List name', exact=True).fill('Prototype')
    click(dialog, 'Create list')
    create_task(page, 'Choose sensors', 'Prototype')
    nav.get_by_role('link', name='Root folder', exact=True).click()
    snapshot(page, evidence, 'workspace-root-tree')
    click(directory, 'List menu for Prototype')
    expect(dialog.get_by_role('button', name='Manage list')).to_be_visible()
    expect(dialog.get_by_role('button', name='New item here')).to_have_count(0)
    click(dialog, 'Delete list')
    click(dialog, 'Cancel')
    expect(directory.get_by_role('button', name='Prototype (1 task)')).to_be_visible()
    expect(directory.get_by_role('button', name='Actions for Design')).to_be_visible()
    page.get_by_role('link', name='Tasks', exact=True).click()
    expect(page.get_by_role('button', name='Open details for Choose sensors')).to_be_visible()


def verify_folder_access(browser, page, url, evidence):
    def button(scope, name):
        return scope.get_by_role('button', name=name, exact=True)

    def link(scope, name):
        return scope.get_by_role('link', name=name, exact=True)

    def create(name):
        page.get_by_label('Folder name', exact=True).fill(name)
        button(page, 'Create shared folder').click()
        expect(page.get_by_role('heading', name=name, exact=True)).to_be_visible()

    def contents(scope):
        return scope.get_by_role('navigation', name='Team folder')

    guest = browser.new_context(viewport={'width': 320, 'height': 640})
    try:
        other = guest.new_page()
        other.goto(url + '#workspace-pages')
        button(other.get_by_role('main'), 'New item').click()
        button(other, 'Shared folder').click()
        button(other, 'Create account').click()
        other.get_by_role('textbox', name='Username').fill('folder-member')
        other.locator('input[name=password]').fill('folder verification password')
        button(other, 'Create account').click()
        expect(other.get_by_label('Folder name', exact=True)).to_be_visible()
        other.keyboard.press('Escape')
        link(other.locator('.workspace-sidebar'), 'Teams').click()
        expect(other.get_by_label('User ID', exact=True)).to_be_visible()
        member_id = other.get_by_label('User ID', exact=True).input_value()
        button(page.locator('.workspace-sidebar'), 'New item').click()
        button(page, 'Shared folder').click()
        create('Engineering')
        link(contents(page), 'People').click()
        team_id = page.get_by_label('Team ID', exact=True).input_value()
        other.get_by_label('Team ID', exact=True).fill(team_id)
        button(other, 'Request to join').click()
        expect(other.get_by_text('Request sent.', exact=False)).to_be_visible()
        expect(link(other, 'Engineering')).to_have_count(0)
        page.reload()
        button(page, 'Approve').click()
        permission = page.get_by_label('Allow folder-member to add people')
        # The checkbox reflects the server response, which can arrive after the click.
        expect(permission).not_to_be_checked()
        permission.click()
        expect(permission).to_be_checked()
        link(page.get_by_role('main'), 'Engineering').click()
        button(page, 'New folder').click()
        create('Hardware')
        page.get_by_label('Upload to Hardware', exact=True).set_input_files(
            {'name': 'Board.txt', 'mimeType': 'text/plain', 'buffer': b'Pin map'})
        link(contents(page), 'Board.txt').click()
        expect(page.get_by_text('Pin map', exact=True)).to_be_visible()
        link(page.get_by_role('main'), 'Hardware').click()
        for kind, title in [('Note', 'Design brief'), ('Document', 'Assembly'), ('List', 'Review'), ('Chat', 'lab')]:
            button(page.get_by_role('main'), 'New item').click()
            picker = page.get_by_role('dialog', name='New item')
            button(picker, kind).click()
            picker.get_by_label(kind + ' name').fill(title)
            button(picker, 'Create ' + kind.lower()).click()
            if kind in ('Note', 'Document'):
                page.get_by_label('Page content').fill('Testing ' + title)
                button(page, 'Save').click()
                expect(page.get_by_text('Saved', exact=True)).to_be_visible()
            elif kind == 'List':
                page.get_by_label('New team task').fill('Check pins')
                button(page.get_by_role('main'), 'Add task').click()
                expect(page.get_by_text('Check pins', exact=True)).to_be_visible()
            else:
                expect(page.get_by_role('region', name='Channel lab')).to_be_visible()
            link(page.get_by_role('main'), 'Hardware').click()
        expect(link(contents(page), 'Review')).to_be_visible()
        snapshot(page, evidence, 'accounts-file-tree')
        icons = {}
        for kind, title in [('People', 'People'), ('List', 'Review'), ('Chat', 'lab')]:
            target = link(contents(page), title)
            icons[kind] = target.locator('svg path').get_attribute('d')
            button(contents(page), 'Rename ' + kind.lower() + ' ' + title).click()
            dialog = page.get_by_role('dialog')
            dialog.get_by_label('New name').fill('Ortak')
            button(dialog, 'Save').click()
            expect(contents(page).locator(f'a[aria-description="{kind}"]')).to_have_text('Ortak')
        page.reload()
        expect(link(contents(page), 'Ortak')).to_have_count(3)
        assert len(set(icons.values())) == 3
        for kind, icon in icons.items():
            target = contents(page).locator(f'a[aria-description="{kind}"]')
            expect(target.locator('svg path')).to_have_attribute('d', icon)
        snapshot(page, evidence, 'accounts-renamed-files')
        contents(page).locator('a[aria-description="People"]').click()
        expect(permission).to_be_checked()
        permission.click()
        expect(permission).not_to_be_checked()
        snapshot(page, evidence, 'accounts-inherited')
        other.reload()
        link(other.locator('.workspace-sidebar'), 'Root folder').click()
        link(other.get_by_role('main'), 'Engineering').click()
        link(contents(other), 'Hardware').click()
        link(contents(other), 'Assembly').click()
        expect(other.get_by_label('Page content')).to_have_value('Testing Assembly')
        link(other.get_by_role('main'), 'Hardware').click()
        contents(other).locator('a[aria-description="List"]').click()
        expect(other.get_by_text('Check pins', exact=True)).to_be_visible()
        link(other.get_by_role('main'), 'Hardware').click()
        contents(other).locator('a[aria-description="People"]').click()
        expect(other.get_by_role('list', name='Members of Hardware')).to_contain_text('@folder-member')
        expect(button(other, 'Add person')).to_have_count(0)
        snapshot(other, evidence, 'accounts-member-mobile')
        page.once('dialog', lambda dialog: dialog.accept())
        button(page, 'Block folder-member').click()
        expect(button(page, 'Unblock folder-member')).to_be_visible()
        other.reload()
        link(other.locator('.workspace-sidebar'), 'Root folder').click()
        link(other.get_by_role('main'), 'Engineering').click()
        expect(contents(other)).to_be_visible()
        expect(link(contents(other), 'Hardware')).to_have_count(0)
        button(page, 'Unblock folder-member').click()
        expect(permission).to_be_visible()
        other.reload()
        expect(link(contents(other), 'Hardware')).to_be_visible()

        link(page.locator('.workspace-sidebar'), 'Root folder').click()
        root = page.get_by_role('main', name='Root folder')
        button(root, 'Actions for Lab').click()
        button(page, 'New item here').click()
        button(page, 'Note').click()
        page.get_by_label('Page title').fill('Checklist')
        button(page, 'Create note').click()
        page.get_by_label('Page content').fill('Use the blue cable')
        link(page.locator('.workspace-sidebar'), 'Root folder').click()
        button(root, 'Actions for Lab').click()
        button(page, 'New item here').click()
        button(page, 'File').click()
        page.get_by_label('Choose local files').set_input_files(
            {'name': 'Pins.txt', 'mimeType': 'text/plain', 'buffer': b'GND'})
        button(page, 'Upload files').click()
        expect(root.get_by_text('Pins.txt', exact=True)).to_be_visible()
        button(root, 'Actions for Lab').click()
        button(page, 'New item here').click()
        button(page, 'People').click()
        preview = page.get_by_role('dialog', name='Add People')
        expect(preview).to_contain_text('Checklist')
        expect(preview).to_contain_text('Pins.txt')
        expect(preview).not_to_contain_text('Design')
        snapshot(page, evidence, 'accounts-preview')
        def lose_response(route):
            assert route.fetch().status == 200
            route.abort()

        page.route('**/team/account/publish', lose_response, times=1)
        button(preview, 'Add People').click()
        expect(preview.get_by_role('alert')).to_contain_text('Retry here')
        expect(root.get_by_text('Pins.txt', exact=True)).to_be_visible()
        button(preview, 'Add People').click()
        expect(link(page.locator('.workspace-sidebar'), 'Lab')).to_have_count(1)
        expect(page.get_by_role('list', name='Members of Lab')).to_contain_text('@test-member')
        other.reload()
        expect(link(other, 'Lab')).to_have_count(0)
        page.get_by_label('Account username').fill(member_id)
        button(page, 'Add person').click()
        expect(page.get_by_role('list', name='Members of Lab')).to_contain_text('@folder-member')
        other.reload()
        link(other.locator('.workspace-sidebar'), 'Root folder').click()
        link(other.get_by_role('main'), 'Lab').click()
        link(contents(other), 'Pins.txt').click()
        expect(other.get_by_text('GND', exact=True)).to_be_visible()
        link(other.get_by_role('main'), 'Lab').click()
        expect(link(contents(other), 'Design')).to_have_count(0)
        link(contents(other), 'Checklist').click()
        expect(other.get_by_label('Page content')).to_have_value('Use the blue cable')
        snapshot(other, evidence, 'accounts-published-mobile')
        page.reload()
        expect(page.get_by_role('list', name='Members of Lab')).to_contain_text('@folder-member')
    finally:
        guest.close()


def run_feature(feature, browser, url, evidence):
    context = browser.new_context(accept_downloads=True, viewport={'width': 1440, 'height': 1000})
    requests = []
    errors = []
    context.on('request', lambda request: requests.append({'method': request.method, 'url': request.url}))
    page = context.new_page()
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda message: errors.append(message.text)
            if message.type == 'error' and 'same key' in message.text else None)
    try:
        page.goto(url, wait_until='domcontentloaded')
        expect(page.get_by_role('heading', name='uduzgak', exact=True)).to_be_visible()
        snapshot(page, evidence, f'{feature}-before')
        if feature == 'workspace':
            skip = page.get_by_role('link', name='Skip to content')
            page.keyboard.press('Tab')
            expect(skip).to_be_focused()
            page.keyboard.press('Enter')
            expect(page.get_by_role('main')).to_be_focused()
        create_workspace(page)
        if feature == 'workspace':
            nav = page.get_by_role('navigation', name='Main menu')
            sidebar = page.locator('.workspace-sidebar')
            expect(nav.get_by_role('link', name='Goals', exact=True)).to_have_count(0)
            expect(nav.get_by_role('navigation', name='Folder tree')).to_be_visible()
            logo = sidebar.get_by_role('link', name='Tasks').locator('svg')
            toggle = sidebar.locator('.collapse-tree')
            before_toggle = [item.bounding_box() for item in (logo, toggle.locator('svg'))]
            sidebar.get_by_role('button', name='Collapse sidebar').click()
            for item, before in zip((logo, toggle.locator('svg')), before_toggle):
                after = item.bounding_box()
                assert abs(after['x'] - before['x']) <= 1 and abs(after['y'] - before['y']) <= 1, (before, after)
            expect(nav.get_by_role('navigation', name='Folder tree')).to_be_hidden()
            expect(page.get_by_label('View list', exact=True)).to_be_visible()
            expect(nav.get_by_role('link', name='Teams')).to_be_visible()
            sidebar.get_by_role('button', name='Expand sidebar').click()
            expect(page.locator('#workspace-team')).to_be_hidden()
            expect(page.locator('#workspace-data-sync')).to_be_hidden()
            for width in (1440, 390, 320):
                page.set_viewport_size({'width': width, 'height': 900})
                page.evaluate('window.scrollTo(0, 0)')
                rail = sidebar.bounding_box()
                assert rail['x'] == 0 and rail['height'] > rail['width']
                assert page.locator('.workspace-main-content').bounding_box()['x'] == rail['width']
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                page.get_by_role('link', name='Data & sync', exact=True).click()
                expect(page.get_by_role('heading', name='Data & sync', exact=True)).to_be_in_viewport()
                expect(page.get_by_role('main')).to_be_focused()
                expect(skip).to_have_attribute('href', '#workspace-data-sync')
                expect(page.locator('#workspace-content')).to_be_hidden()
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                page.get_by_role('link', name='Back to tasks', exact=True).click()
                expect(page.get_by_role('main')).to_be_in_viewport()
            page.set_viewport_size({'width': 1440, 'height': 1000})
            page.get_by_role('link', name='Manage list', exact=True).click()
            expect(page.get_by_role('heading', name='List management', exact=True)).to_be_in_viewport()
            verify_task_menu_scroll(page)
            page.set_viewport_size({'width': 1440, 'height': 1000})
            task_actions = page.get_by_role('button', name=f'Task actions for {TASK}', exact=True)
            expect(task_actions).to_have_attribute('aria-expanded', 'false')
            task_actions.click()
            expect(page.get_by_role('button', name=f'Duplicate task {TASK}', exact=True)).to_be_visible()
            page.keyboard.press('Escape')
            expect(task_actions).to_be_focused()
            expect(task_actions).to_have_attribute('aria-expanded', 'false')
            page.get_by_role('button', name=f'Open details for {TASK}', exact=True).click()
            expect(page.get_by_role('complementary', name='Task details')).to_be_visible()
            heading = page.get_by_role('heading', name=f'Task details: {TASK}', exact=True)
            expect(page.get_by_label(f"Status in details for {TASK}", exact=True)).to_be_visible()
            expect(heading).to_be_focused()
            assert heading.bounding_box()['x'] >= nav.bounding_box()['x'] + nav.bounding_box()['width']
            snapshot(page, evidence, 'workspace-task-details')
            checklist = page.get_by_label(f'Checklist item for {TASK}', exact=True)
            expect(checklist).to_be_hidden()
            expect(page.get_by_label(f'Subtask title for {TASK}', exact=True)).to_be_hidden()
            page.locator('.task-checklist summary').click()
            tracked = page.get_by_label(f'Add tracked minutes for {TASK}', exact=True)
            checklist.fill('Review verification')
            page.locator(".task-tools summary").filter(has_text="Time tracking").click()
            tracked.fill('15')
            expect(nav.get_by_role('link', name='Automations')).to_have_count(0)
            for name in ('Teams', 'Root folder'):
                link = nav.get_by_role('link', name=name, exact=True)
                link.click()
                expect(link).to_have_attribute('aria-current', 'page')
                expect(page.get_by_role('main', name=name, exact=True)).to_be_focused()
                expect(skip).to_have_attribute('href', link.get_attribute('href'))
                expect(page.locator('#workspace-content')).to_be_hidden()
            page.go_back()
            expect(page.get_by_role('heading', name='Teams', exact=True)).to_be_visible()
            page.go_forward()
            expect(page.get_by_role('heading', name='/', exact=True)).to_be_visible()
            page.get_by_role('button', name='Settings').click()
            expect(page.get_by_role('dialog', name='Settings')).to_be_visible()
            page.keyboard.press('Escape')
            page.get_by_role('link', name='Tasks', exact=True).click()
            expect(checklist).to_have_value('Review verification')
            expect(tracked).to_have_value('15')
            page.get_by_role('button', name='Board', exact=True).click()
            page.set_viewport_size({'width': 390, 'height': 900})
            picker = page.get_by_label('Task view', exact=True)
            expect(picker).to_be_visible()
            expect(picker).to_have_value('board')
            expect(picker.locator('option')).to_have_text(['List', 'Board', 'Calendar', 'Timeline'])
            picker.select_option('list')
            rows = page.get_by_role('list', name=f'Task list for {PROJECT}', exact=True)
            for width in (390, 320):
                page.set_viewport_size({'width': width, 'height': 900})
                fields = rows.locator('.task-quick-fields :is(input,select)')
                expect(fields).to_have_count(4)
                assert fields.evaluate_all('(fields) => fields.every(field => field.getBoundingClientRect().right <= innerWidth)')
            picker.select_option('calendar')
            page.set_viewport_size({'width': 1440, 'height': 1000})
            expect(page.get_by_role('button', name='Calendar', exact=True)).to_have_attribute('aria-pressed', 'true')
            calendar_target = page.locator('.calendar-tasks .task-row-selection').first
            expect(calendar_target).to_be_visible()
            target_box = calendar_target.bounding_box()
            assert target_box and min(target_box['width'], target_box['height']) >= 24
            expect(page.get_by_role('group', name='Task views', exact=True).get_by_role('button')).to_have_count(4)
            for mode in ('list', 'timeline'):
                page.get_by_role('button', name=mode.capitalize(), exact=True).click()
                view = page.get_by_role('list', name=f'Task {mode} for {PROJECT}', exact=True)
                expect(view.get_by_role('button', name=f'Open details for {TASK}', exact=True)).to_be_visible()
                expect(page.get_by_role('button', name=f'Open details for {TASK}', exact=True)).to_have_count(1)
                status = 'Status in details' if mode == 'list' else 'Status'
                expect(page.get_by_role('complementary', name='Task details').get_by_label(f'{status} for {TASK}', exact=True)).to_be_visible()
                page.set_viewport_size({'width': 390, 'height': 900})
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                snapshot(page, evidence, f'workspace-{mode}-mobile')
                page.set_viewport_size({'width': 1440, 'height': 1000})
            page.get_by_role('button', name='List', exact=True).click()
            expect(checklist).to_have_value('Review verification')
            expect(tracked).to_have_value('15')
            page.get_by_role('button', name=f'Add checklist item to {TASK}', exact=True).click()
            page.get_by_role('button', name=f'Add tracked time for {TASK}', exact=True).click()
            expect(page.get_by_label(f'Checklist progress for {TASK}')).to_have_text('0/1 checklist items complete')
            expect(page.get_by_text(f'Tracked time for {TASK}: 15 minutes', exact=True)).to_be_visible()
            page.get_by_role('button', name='Settings', exact=True).click()
            settings = page.get_by_role('dialog', name='Settings')
            expect(settings.get_by_role('button', name='Automations', exact=True)).to_have_count(0)
            expect(settings.get_by_role('button', name='People', exact=True)).to_have_count(0)
            expect(settings.get_by_role('button', name='Areas')).to_have_count(0)
            page.get_by_role('button', name='Tags', exact=True).click()
            tag = page.get_by_label('Tag name', exact=True)
            tag.fill('Unsaved tag')
            page.get_by_role('button', name='Custom fields', exact=True).click()
            expect(tag).to_be_hidden()
            page.get_by_role('button', name='Tags', exact=True).click()
            expect(tag).to_have_value('Unsaved tag')
            page.get_by_role('button', name='Custom fields', exact=True).click()
            page.get_by_label('Custom field name', exact=True).fill('Verification note')
            page.get_by_label('Custom field type', exact=True).select_option('text')
            page.get_by_role('button', name='Add custom field', exact=True).click()
            page.get_by_role('button', name='Close settings').click()
            field = page.get_by_label(f'Custom field Verification note for {TASK}', exact=True)
            field.fill('A saved note')
            field.press('Tab')
            page.reload(wait_until='domcontentloaded')
            page.get_by_role('button', name=f'Open details for {TASK}', exact=True).click()
            expect(field).to_have_value('A saved note')
            page.get_by_label(f'Status for {TASK}', exact=True).select_option('doing')
            page.reload(wait_until='domcontentloaded')
            expect(page.get_by_role('heading', name=PROJECT, exact=True)).to_be_visible()
            expect(page.get_by_label(f'Status for {TASK}', exact=True)).to_have_value('doing')
            data = json.loads(stored_workspace(page))['workspace']
            assert any(task['title'] == TASK and task['status'] == 'doing' for task in data['tasks'])
            # Fault injection in this disposable context only. Drive the rejected
            # edit and its explicit retry through the ordinary UI.
            before = stored_workspace(page)
            page.get_by_role('button', name=f'Open details for {TASK}', exact=True).click()
            title = page.get_by_label(f'Title for {TASK}', exact=True)
            save = page.get_by_role('button', name=f'Save title for {TASK}', exact=True)
            with reject_workspace_writes(page):
                title.fill('Retained verification draft')
                save.click()
                expect(page.get_by_role('alert').filter(has_text='Synthetic storage unavailable')).to_be_visible()
                expect(title).to_have_value('Retained verification draft')
                assert stored_workspace(page) == before
                page.get_by_role('link', name='Manage list', exact=True).click()
                description = page.get_by_label(f'Description for {PROJECT}', exact=True)
                description.fill('Retained project description')
                page.get_by_role('button', name=f'Save list description for {PROJECT}', exact=True).click()
                expect(description).to_have_value('Retained project description')
                expect(page.get_by_role('alert').filter(has_text='Synthetic storage unavailable')).to_be_visible()
                assert stored_workspace(page) == before
                snapshot(page, evidence, 'workspace-rejected-edit')
            save.click()
            page.get_by_role('button', name=f'Save list description for {PROJECT}', exact=True).click()
            expect(page.get_by_label('Status for Retained verification draft', exact=True)).to_have_value('doing')
            page.reload(wait_until='domcontentloaded')
            expect(page.get_by_label('Status for Retained verification draft', exact=True)).to_have_value('doing')
            page.get_by_role('link', name='Manage list', exact=True).click()
            expect(page.get_by_label(f'Description for {PROJECT}', exact=True)).to_have_value('Retained project description')
            page.get_by_label(f'Section name for {PROJECT}', exact=True).fill('Review list')
            page.get_by_role('button', name=f'Add section to {PROJECT}', exact=True).click()
            rename = page.get_by_label('Rename section Review list', exact=True)
            rename.click()
            list_name = page.get_by_label('Name for section Review list', exact=True)
            list_name.fill('Release list')
            page.get_by_role('button', name='Save section name for Review list', exact=True).click()
            expect(page.get_by_label('Rename section Release list', exact=True)).to_be_focused()
            expect(page.get_by_label('Name for section Release list', exact=True)).to_be_hidden()
            page.get_by_label(f'Section for new task in {PROJECT}', exact=True).select_option(label='Release list')
            page.get_by_label(f'Task title for {PROJECT}', exact=True).fill('Bulk verification task')
            page.get_by_role('button', name='Delete section Release list', exact=True).click()
            create_task(page, 'Bulk verification task')
            data = json.loads(stored_workspace(page))['workspace']
            assert any(task['title'] == 'Bulk verification task' and not task.get('listId') for task in data['tasks'])
            page.get_by_label('Select all visible tasks', exact=True).check()
            page.get_by_role('button', name='Show task filters', exact=True).click()
            page.get_by_label('Filter by status', exact=True).select_option('todo')
            expect(page.get_by_text('1 task selected', exact=True)).to_be_visible()
            page.get_by_role('button', name='Hide task filters', exact=True).click()
            expect(page.get_by_label('Search tasks', exact=True)).to_be_visible()
            expect(page.get_by_role('group', name='Task views', exact=True)).to_be_visible()
            page.get_by_label('Bulk status', exact=True).select_option('done')
            page.get_by_role('button', name='Apply bulk status', exact=True).click()
            expect(page.get_by_text('0 tasks selected', exact=True)).to_be_visible()
            page.get_by_role('button', name='Show task filters', exact=True).click()
            page.get_by_label('Filter by status', exact=True).select_option('all')
            page.get_by_role('button', name='Exit bulk selection mode', exact=True).click()
            expect(page.get_by_label('Status for Bulk verification task', exact=True)).to_have_value('done')
            expect(page.get_by_label('Status for Retained verification draft', exact=True)).to_have_value('doing')
            snapshot(page, evidence, 'workspace-bulk-visible-only')
            source = 'Retained verification draft'
            target = 'Bulk verification task'
            page.get_by_role('button', name=f'Open details for {source}', exact=True).click()
            page.locator(".task-tools summary").filter(has_text="Relationships").click()
            page.get_by_label(f'Relationship target from {source}', exact=True).select_option(label=f'Target: {target}')
            page.get_by_role('button', name=f'Add relationship from {source}', exact=True).click()
            expect(page.get_by_text(f'Blocks {target}', exact=True)).to_be_visible()
            attachment = page.get_by_label(f'Add attachment for {source}', exact=True)
            page.locator(".task-tools summary").filter(has_text="Attachments").click()
            attachment.set_input_files({'name': 'verification.txt', 'mimeType': 'text/plain', 'buffer': b'verify'})
            expect(page.locator('.task-detail-panel').get_by_text('verification.txt', exact=True)).to_be_visible()
            page.reload(wait_until='domcontentloaded')
            page.get_by_role('button', name=f'Open details for {target}', exact=True).click()
            page.locator(".task-tools summary").filter(has_text="Relationships").click()
            expect(page.get_by_text(f'Blocked by {source}', exact=True)).to_be_visible()
            page.get_by_role('button', name=f'Open details for {source}', exact=True).click()
            page.locator(".task-tools summary").filter(has_text="Attachments").click()
            expect(page.locator('.task-detail-panel').get_by_text('verification.txt', exact=True)).to_be_visible()
            data = json.loads(stored_workspace(page))['workspace']
            saved_task = next(task for task in data['tasks'] if task['title'] == source)
            saved_attachment = saved_task['attachments'][0]
            assert saved_attachment['name'] == 'verification.txt' and saved_attachment['sizeBytes'] == 6
            assert set(saved_attachment) == {'id', 'name', 'sizeBytes', 'mediaType', 'addedAt', 'fileId'}
            with page.expect_download() as received:
                page.get_by_role('button', name='Download verification.txt', exact=True).click()
            assert received.value.path().read_bytes() == b'verify'
            page.get_by_role('button', name=f'Delete attachment verification.txt from {source}', exact=True).click()
            expect(page.locator('.task-detail-panel').get_by_text('verification.txt', exact=True)).to_have_count(0)
            expect(nav.get_by_role('button', name='verification.txt')).to_be_visible()
            snapshot(page, evidence, 'workspace-relationship-reload')

            long_name = 'YörüngeHesaplamalarıİçinÖlçümSonuçları_2026_Revizyon_23'
            page.set_viewport_size({'width': 320, 'height': 640})
            nav.get_by_role('button', name='New item', exact=True).click()
            page.get_by_role('dialog').get_by_role('button', name='List', exact=True).click()
            expect(page.get_by_label('List name', exact=True)).to_be_in_viewport(ratio=1)
            page.get_by_label('List name', exact=True).fill(long_name)
            page.get_by_role('button', name='Create list', exact=True).click()
            expect(page.get_by_label(f'Task title for {long_name}', exact=True)).to_be_focused()
            page.set_viewport_size({'width': 1440, 'height': 1000})
            page.get_by_role('link', name='Teams', exact=True).click()
            nav.get_by_role('button', name=f'{long_name} (0 tasks)', exact=True).click()
            expect(page.get_by_role('heading', name=long_name, exact=True)).to_be_visible()
            expect(page.locator('#workspace-team')).to_be_hidden()
            for width in (390, 320):
                page.set_viewport_size({'width': width, 'height': 480})
                page.evaluate('window.scrollTo(0, document.body.scrollHeight)')
                nav.get_by_role('link', name='Teams').click()
                expect(page.get_by_role('heading', name='Teams', exact=True)).to_be_in_viewport(ratio=1)
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), width
                page.get_by_role('link', name='View tasks').click()
                expect(page.get_by_role('heading', name=long_name, exact=True)).to_be_visible()

            verify_root_tree(page, nav, evidence)

        elif feature == 'accounts':
            nav = page.get_by_role('navigation', name='Main menu')
            def click(name):
                page.get_by_role('button', name=name, exact=True).click()

            def credentials():
                page.get_by_role('textbox', name='Username').fill('test-member')
                page.locator('input[name=password]').fill('disposable browser test')

            nav.get_by_role('link', name='Teams').click()
            click('Create account')
            credentials()
            page.get_by_label('Team key', exact=True).fill(TEAM_KEYS['Design'])
            click('Create account')
            expect(page.get_by_role('heading', name='Design')).to_be_visible()
            nav.get_by_role('link', name='Teams').click()
            owner_id = page.get_by_label('User ID', exact=True).input_value()
            page.get_by_label('Team key', exact=True).fill(TEAM_KEYS['Research'])
            click('Join team')
            expect(page.get_by_role('heading', name='Research')).to_be_visible()
            page.reload()
            expect(page.get_by_role('heading', name='Research')).to_be_visible()
            expect(nav.get_by_role('link', name='Design')).to_be_visible()
            tree = nav.get_by_role('navigation', name='Folder tree')
            team_folder = page.get_by_role('navigation', name='Team folder')
            expect(team_folder.get_by_role('link', name='Files', exact=True)).to_have_count(0)
            for name in ('Chat', 'Tasks', 'People'):
                expect(team_folder.get_by_role('link', name=name, exact=True)).to_be_visible()
            tree.get_by_role('link', name='People', exact=True).click()
            expect(page.get_by_role('list', name='Members of Research')).to_contain_text('@test-member')
            snapshot(page, evidence, 'accounts-restored')
            nav.get_by_role('link', name='Root folder').click()
            root = page.get_by_role('main', name='Root folder')
            root.get_by_role('button', name='New item').click()
            click('Folder')
            page.get_by_label('Folder name', exact=True).fill('Lab')
            click('Create folder')
            root.get_by_role('button', name='Actions for Design').click()
            click('Move to…')
            page.get_by_role('dialog').get_by_role('combobox', name='Folder', exact=True).select_option('Lab')
            click('Move')
            page.reload()
            folder = root.locator('details').filter(has=page.locator('summary[title="Lab"]'))
            expect(folder.get_by_role('link', name='Design')).to_be_visible()
            root.get_by_role('searchbox').fill('Desig')
            expect(root.get_by_role('link', name='Design')).to_be_visible()
            root.get_by_role('searchbox').fill('')
            tree.get_by_role('link', name='Research').click()
            expect(page.get_by_role('heading', name='Research')).to_be_visible()
            other = context.new_page()
            other.goto(url)
            expect(other.get_by_role('link', name='Research')).to_be_visible()
            click('Sign out · @test-member')
            expect(other.get_by_role('link', name='Research')).to_have_count(0)
            other.close()
            nav.get_by_role('link', name='Root folder').click()
            root.get_by_role('button', name='Actions for Lab').click()
            click('Add People')
            page.get_by_role('textbox', name='Username or user ID').fill(owner_id)
            page.locator('input[name=password]').fill('disposable browser test')
            snapshot(page, evidence, 'accounts-inline')
            click('Sign in')
            preview = page.get_by_role('dialog', name='Add People')
            expect(preview).to_contain_text('@test-member')
            page.keyboard.press('Escape')
            expect(root.get_by_role('button', name='Actions for Lab')).to_be_visible()
            expect(nav.get_by_role('link', name='Research')).to_be_visible()
            root.get_by_role('link', name='Design').click()
            expect(page.get_by_role('heading', name='Design')).to_be_visible()
            expect(tree.get_by_role('link', name='Design')).to_be_visible()
            verify_folder_access(browser, page, url, evidence)

        elif feature == 'board':
            page.get_by_role('button', name='Board', exact=True).click()
            status = page.get_by_label(f'Status for {TASK}', exact=True)
            expect(status).to_be_visible()
            status.select_option('doing')
            expect(status).to_be_focused()
            expect(page.get_by_label(f'Status for {TASK}', exact=True)).to_have_value('doing')
            snapshot(page, evidence, 'board-moved')
            undo = page.get_by_role('button', name='Undo Board status change', exact=True)
            before = stored_workspace(page)
            with reject_workspace_writes(page):
                undo.click()
                expect(page.get_by_role('status', name='Board drag result')).to_contain_text('Synthetic storage unavailable')
                expect(page.get_by_label(f'Status for {TASK}', exact=True)).to_have_value('doing')
                assert stored_workspace(page) == before
            undo.click()
            expect(page.get_by_label(f'Status for {TASK}', exact=True)).to_have_value('todo')
            page.get_by_label(f'To do board task {TASK}', exact=True).get_by_text(TASK, exact=True).drag_to(
                page.get_by_label('Drop task into Doing', exact=True)
            )
            expect(page.get_by_label(f'Status for {TASK}', exact=True)).to_have_value('doing')
            expect(page.get_by_role('button', name='Undo Board status change', exact=True)).to_be_visible()
            expect(page.get_by_role('list', name='Doing tasks', exact=True).get_by_label(f'Doing board task {TASK}', exact=True)).to_be_visible()
            snapshot(page, evidence, 'board-dragged')
            expect(page.get_by_label(f'Due date for {TASK}', exact=True)).to_have_count(0)
            page.get_by_label(f'Dates for {TASK}', exact=True).click()
            page.get_by_label(f'Due date for {TASK}', exact=True).fill('2026-12-06')
            expect(page.get_by_role('button', name='Undo Board status change', exact=True)).to_have_count(0)
            page.get_by_role('button', name=f'Open details for {TASK}', exact=True).click()
            page.locator(".task-tools summary").filter(has_text="Location and recurrence").click()
            page.get_by_label(f'Recurrence for {TASK}', exact=True).select_option('day')
            status.select_option('done')
            expect(page.get_by_role('button', name='Undo Board status change', exact=True)).to_have_count(0)
            data = json.loads(stored_workspace(page))['workspace']
            occurrences = [task for task in data['tasks'] if task['title'] == TASK]
            assert sorted(task['status'] for task in occurrences) == ['done', 'todo']
            page.reload(wait_until='domcontentloaded')
            expect(page.get_by_label(f'Status for {TASK}', exact=True)).to_have_count(2)
        elif feature == 'gantt':
            page.get_by_role('button', name='Timeline', exact=True).click()
            page.get_by_role('button', name=f'Open details for {TASK}', exact=True).click()
            page.get_by_label(f'Start date for {TASK}', exact=True).fill('2026-12-06')
            page.get_by_label(f'Due date for {TASK}', exact=True).fill('2026-12-08')
            page.get_by_role('button', name=f'Apply dates for {TASK}', exact=True).press('Enter')
            expect(page.get_by_label(f'Start date for {TASK}', exact=True)).to_have_value('2026-12-06')
            expect(page.get_by_label(f'Due date for {TASK}', exact=True)).to_have_value('2026-12-08')
            page.get_by_text('Planning tools', exact=True).click()
            page.get_by_role('button', name='Show Gantt working-day analysis', exact=True).click()
            workweek = page.get_by_role('button', name='Use Sunday-Thursday Gantt workweek', exact=True)
            workweek.click()
            expect(workweek).to_have_attribute('aria-pressed', 'true')
            page.get_by_label('Gantt non-working date', exact=True).fill('2026-12-07')
            page.get_by_role('button', name='Add Gantt non-working date', exact=True).click()
            expect(page.get_by_role('list', name='Gantt non-working dates')).to_contain_text('2026-12-07')
            snapshot(page, evidence, 'gantt-calendar')
            page.get_by_role('button', name='List', exact=True).click()
            expect(page.get_by_role('list', name=f'Task timeline for {PROJECT}', exact=True)).to_have_count(0)
            page.get_by_role('button', name='Timeline', exact=True).click()
            page.get_by_text('Planning tools', exact=True).click()
            expect(workweek).to_have_attribute('aria-pressed', 'true')
            page.reload(wait_until='domcontentloaded')
            page.get_by_role('button', name=f'Open details for {TASK}', exact=True).click()
            expect(page.get_by_label(f'Start date for {TASK}', exact=True)).to_have_value('2026-12-06')
            expect(page.get_by_label(f'Due date for {TASK}', exact=True)).to_have_value('2026-12-08')
            page.get_by_text('Planning tools', exact=True).click()
            page.get_by_role('button', name='Show Gantt working-day analysis', exact=True).click()
            expect(workweek).to_have_attribute('aria-pressed', 'true')
            expect(page.get_by_role('list', name='Gantt non-working dates')).to_contain_text('2026-12-07')
        elif feature == 'search':
            create_task(page, 'Unrelated task')
            query = page.get_by_label('Search tasks', exact=True)
            before = stored_workspace(page)
            query.fill(TASK)
            expect(page.get_by_label(f'Status for {TASK}', exact=True)).to_be_visible()
            expect(page.get_by_label('Status for Unrelated task', exact=True)).to_have_count(0)
            snapshot(page, evidence, 'search-filtered')
            query.fill('')
            expect(page.get_by_label('Status for Unrelated task', exact=True)).to_be_visible()
            assert stored_workspace(page) == before
        elif feature == 'backup':
            page.get_by_role('link', name='Data & sync', exact=True).click()
            with page.expect_download() as download:
                page.get_by_role('button', name='Export backup', exact=True).click()
            target = evidence / 'workspace-backup.json'
            download.value.save_as(target)
            document = json.loads(target.read_text(encoding='utf-8'))
            assert document['version'] == 1 and any(task['title'] == TASK for task in document['workspace']['tasks'])
            with browser.new_context(viewport={'width': 1440, 'height': 1000}) as recipient:
                restored = recipient.new_page()
                restored.goto(url)
                expect(restored.get_by_role('heading', name='Create your first list', exact=True)).to_be_visible()
                restored.get_by_role('link', name='Data & sync', exact=True).click()
                picker = restored.get_by_label('Import backup', exact=True)
                picker.set_input_files(target)
                expect(restored.get_by_role('button', name='Cancel import')).to_be_focused()
                snapshot(restored, evidence, 'backup-preview')
                restored.keyboard.press('Escape')
                expect(restored.get_by_role('region', name='Review backup')).to_have_count(0)
                expect(picker).to_be_focused()
                picker.set_input_files(target)
                restored.get_by_role('button', name='Replace local data', exact=True).click()
                restored.get_by_role('link', name='Back to tasks', exact=True).click()
                expect(restored.get_by_label(f'Status for {TASK}', exact=True)).to_be_visible()
                snapshot(restored, evidence, 'backup-restored')
                verify_large_import(restored, target, evidence)
            verify_recovery(page, evidence)
        elif feature == 'staging':
            page.get_by_role('link', name='Data & sync', exact=True).click()
            prior = stored_workspace(page)
            expect(page.get_by_role('button', name='Export backup')).to_be_visible()
            check = page.get_by_role('button', name='Check server', exact=True)
            expect(check).to_be_hidden()
            page.get_by_text('Encrypted sharing', exact=True).click()
            check.click()
            token = page.get_by_label('Access token', exact=True)
            token.fill('test-only')
            page.get_by_role('radio', name='Temporary relay').check()
            expect(token).to_have_count(0)
            page.get_by_role('radio', name='My server').check()
            check.click()
            expect(token).to_have_value('')
            page.get_by_role('button', name='Close server check').click()
            upload = page.locator('summary').filter(has_text='Upload changes')
            upload.click()
            expect(page.get_by_role('button', name='Upload pending encrypted changes')).to_be_disabled()
            upload.click()
            page.locator('summary').filter(has_text='Prepare changes').click()
            page.get_by_label('Local staging room ID', exact=True).fill('a' * 64)
            page.get_by_label('Local staging encryption key', exact=True).fill('b' * 64)
            page.get_by_label('Task to share', exact=True).select_option(label=TASK)
            page.get_by_role('button', name='Stage encrypted changes', exact=True).click()
            expect(page.get_by_text('1 encrypted change staged locally.', exact=True)).to_be_visible()
            page.get_by_role('button', name='Check local encrypted queue', exact=True).click()
            expect(page.get_by_text('1 encrypted changes pending locally.', exact=True)).to_be_visible()
            assert stored_workspace(page) == prior
            assert all(request['url'].startswith(url) and request['method'] == 'GET' for request in requests), requests
        elif feature == 'remote-preview':
            page.get_by_role('link', name='Data & sync', exact=True).click()
            page.get_by_text('Encrypted sharing', exact=True).click()
            page.locator('summary').filter(has_text='Preview changes').click()
            verify_remote_preview(page, url, evidence)
        assert not errors, errors
        snapshot(page, evidence, f'{feature}-after')
    except Exception:
        snapshot(page, evidence, f'{feature}-failure')
        raise
    finally:
        (evidence / f'{feature}-requests.json').write_text(json.dumps(requests, indent=2), encoding='utf-8')
        (evidence / f'{feature}-errors.json').write_text(json.dumps(errors, indent=2), encoding='utf-8')
        context.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--browser', choices=('chromium', 'firefox', 'webkit'), default='chromium')
    parser.add_argument('--feature', choices=(*FEATURES, 'all'), default='workspace')
    parser.add_argument('--evidence-dir', type=Path, help='Parent directory for a fresh evidence folder')
    args = parser.parse_args()
    if args.evidence_dir:
        args.evidence_dir.mkdir(parents=True, exist_ok=True)
    evidence = Path(tempfile.mkdtemp(prefix='uduzgak-verify-', dir=args.evidence_dir))
    print(f'Evidence: {evidence}', flush=True)
    port = free_port()
    url = f'http://127.0.0.1:{port}/'
    command = ['node', str(ROOT / 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', str(port), '--strictPort']
    report = {'browser': args.browser, 'commit': subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip(), 'url': url, 'features': {}}
    with tempfile.TemporaryDirectory() as team_dir, (evidence / 'vite.log').open('w', encoding='utf-8') as log:
        env = dict(os.environ, TEAM_DIR=team_dir, TEAM_KEYS=json.dumps(TEAM_KEYS))
        process = subprocess.Popen(command, cwd=ROOT, stdout=log, stderr=subprocess.STDOUT, env=env)
        try:
            doctor(process, url)
            with sync_playwright() as playwright:
                options = {'headless': True}
                if executable := os.environ.get(f'VERIFY_{args.browser.upper()}'):
                    options['executable_path'] = executable
                browser = playwright[args.browser].launch(**options)
                report['browser_version'] = browser.version
                try:
                    for feature in FEATURES if args.feature == 'all' else (args.feature,):
                        report['features'][feature] = 'failed'
                        run_feature(feature, browser, url, evidence)
                        report['features'][feature] = 'passed'
                        print(f'PASS {feature}', flush=True)
                finally:
                    browser.close()
        finally:
            process.terminate()
            try:
                process.wait(timeout=5)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait()
            report['vite_stopped'] = process.poll() is not None
            (evidence / 'result.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
    assert (evidence / 'result.json').is_file()
    assert all((evidence / f'{feature}-after.png').is_file() for feature in report['features'])


if __name__ == '__main__':
    main()
