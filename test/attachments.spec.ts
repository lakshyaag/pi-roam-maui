import assert from 'node:assert/strict'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { BACKGROUND_CONTEXT as ctx } from '@earendil-works/pi-roam/v1'
import { makeWorkspace, Things } from '@earendil-works/pi-roam/v1/server'
import { SessionWorkspace } from '@earendil-works/pi-roam/v1/sessions'
import { DESKTOP, openPage, owner } from '@earendil-works/pi-roam/v1/testing'

test('removing a draft image preserves the caption', async t => {
  const page = await openPage({
    plugins: [fileURLToPath(new URL('..', import.meta.url))],
    as: owner, viewport: DESKTOP, ownServer: 'attachment draft',
  }, ctx)
  t.after(() => page.close(ctx))
  const { browser: b, server } = page
  const diagnosis = setTimeout(async () => {
    console.log(await b.evaluate(`({text: document.body.innerText.slice(0,500), editors: [...document.querySelectorAll('[contenteditable=true]')].map(e=>e.innerText), actions:[...document.querySelectorAll('button[aria-label]')].map(e=>e.ariaLabel).slice(-15)})`))
    console.log(b.errors,server.errors)
  },15000)
  t.after(() => clearTimeout(diagnosis))
  const pi = await server.host.root(async root => {
    const things = await root.get(Things, {})
    const workspace = await things.pi({}, root)
    await makeWorkspace(things, SessionWorkspace, {
      workspace, name: 'Field notes', input: {}, by: { kind: 'person', person: page.as.person },
    }, root)
    return workspace
  }, ctx)
  await page.open(`/w/${pi}?app=pi.coding.app`)
  await b.click('[data-coding-item-of="session"] a')
  const editor = '[data-coding-session] [data-composer-field] [contenteditable=true]'
  await b.type(editor, 'Keep this caption')
  await b.evaluate(`(async () => {
    const target = document.querySelector('${editor}')
    const transfer = new DataTransfer()
    const image = await new Promise(resolve => document.createElement('canvas').toBlob(resolve))
    transfer.items.add(new File([image], 'garden.png', {type: 'image/png'}))
    for (const event of ['dragover', 'drop']) {
      target.dispatchEvent(new DragEvent(event, {bubbles:true, cancelable:true, dataTransfer:transfer}))
    }
  })()`)
  const remove = 'button[aria-label="Remove garden.png"]'
  await b.wait(`!!document.querySelector('button[aria-label="Mention garden.png"]')`)

  await b.click(remove)

  await b.wait(`!document.querySelector('${remove}')`)
  assert.equal(await b.evaluate(`document.querySelector('${editor}').innerText.trim()`), 'Keep this caption')
  assert.deepEqual(b.errors, [])
  assert.deepEqual(server.errors, [])
})
