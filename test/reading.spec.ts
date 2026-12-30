import assert from 'node:assert/strict'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { BACKGROUND_CONTEXT as ctx } from '@earendil-works/pi-roam/v1'
import { makeWorkspace, Things } from '@earendil-works/pi-roam/v1/server'
import { SessionWorkspace } from '@earendil-works/pi-roam/v1/sessions'
import { DESKTOP, openPage, owner } from '@earendil-works/pi-roam/v1/testing'

test('desktop text is readable and follows Pi zoom', async t => {
  const page = await openPage({
    plugins: [fileURLToPath(new URL('..', import.meta.url))],
    as: owner, viewport: DESKTOP, ownServer: 'reading size',
  }, ctx)
  t.after(() => page.close(ctx))
  const { browser: b, server } = page
  const pi = await server.host.root(async root => {
    const things = await root.get(Things, {})
    const workspace = await things.pi({}, root)
    await makeWorkspace(things, SessionWorkspace, {
      workspace, name: 'Field notes', input: {}, by: { kind: 'person', person: page.as.person },
    }, root)
    return workspace
  }, ctx)
  await page.open(`/w/${pi}?app=pi.coding.app`)
  assert.deepEqual(server.errors, [])
  await b.click('[data-coding-item-of="session"] a')
  const editor = '[data-coding-session] [data-composer-field] [contenteditable=true]'
  await b.type(editor, 'Draft with descenders: gyp')
  const measure = () => b.evaluate(`(() => {
    const size = sel => parseFloat(getComputedStyle(document.querySelector(sel)).fontSize)
    return [size('${editor}'), size('[data-coding-rail] [data-coding-row-name]')]
  })()`)
  assert.deepEqual(await measure(), [19, 16])
  await b.evaluate("document.documentElement.style.setProperty('font-size', '20px', 'important')")
  assert.deepEqual(await measure(), [23.75, 20])
  assert.deepEqual(b.errors, [])
  assert.deepEqual(server.errors, [])
})
